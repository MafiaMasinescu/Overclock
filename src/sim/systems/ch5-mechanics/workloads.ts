import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import { HW_TUNING, type Connectivity, type LayoutModule } from '../hardware';
import type { ModulePerformance } from '../hardware/physics';
import type { StageSnapshot } from '../tasks';
import { chapter, readChapter, type HasFeature, type Policy, workload } from './state';

export function createWorkloads(network: Connectivity, has: HasFeature,
  policy: (state: GameState, feature: Policy) => boolean) {
  let sample: ModulePerformance;
  const distance = (a: LayoutModule, b: LayoutModule) => network.dataDistance(a, b);
  const linked = (a: LayoutModule, b: LayoutModule) => Number.isFinite(distance(a, b));
  const output = (m: LayoutModule) => sample.compute[m.index]!;
  const bandwidth = (m: LayoutModule) => (m.stats.bandwidth ?? 0) * sample.power[m.index]!;
  const online = (m: LayoutModule) => sample.power[m.index]! >= HW_TUNING.memory.minPowerFactor;
  const withTag = (tag: string) => sample.layout.filter((m) =>
    m.def.chapter === 5 && m.def.tags.includes(tag) && online(m));

  function training(state: GameState, nodes: LayoutModule[], memory: number) {
    const hbm = has(state, 'ch5-hbm-bandwidth') ? withTag('hbm').filter((m) => m.stats.memory) : [];
    const hosts = has(state, 'ch5-data-feed-overhead') ? withTag('host') : [];
    const switches = has(state, 'ch5-fabric-throughput') ? withTag('fabric').filter((m) => !m.def.tags.includes('multicluster')) : [];
    const bridges = has(state, 'ch5-multicluster-fabric') ? withTag('multicluster') : [];
    const packages = has(state, 'ch5-die-to-die-bandwidth') ? withTag('interposer') : [];
    const collectives = policy(state, 'ch5-all-reduce');

    // One training job can span a data component. Each worker competes for its shared links.
    const rates = nodes.map((node) => {
      const peers = nodes.filter((m) => linked(node, m));
      const local = hbm.filter((m) => linked(node, m));
      const feed = local.reduce((sum, m) => sum + bandwidth(m) / (1 + distance(node, m) / 4), 0);
      const fit = Math.min(1, ((node.stats.memory ?? 0) +
        local.reduce((sum, m) => sum + m.stats.memory! / peers.filter((peer) => linked(m, peer)).length, 0)) / memory);
      const hostFactor = hosts.some((m) => linked(node, m)) ? 0.95 : 0.8;
      const packageFactor = !node.def.tags.includes('chiplet') ? 1 :
        Math.min(1, (bandwidth(node) + packages.filter((m) => linked(node, m))
          .reduce((sum, m) => sum + bandwidth(m) / distance(node, m), 0)) / 900_000);
      let fabricFactor = 1;
      if (peers.length > 1) {
        const crossPool = peers.some((m) => network.powerSupplyFor(m).pool !== network.powerSupplyFor(node).pool);
        const bottleneck = Math.max(bandwidth(node) * (crossPool ? 0.2 : 0.5),
          ...switches.filter((m) => linked(node, m)).map((m) => bandwidth(m) * (crossPool ? 0.4 : 1)),
          ...bridges.filter((m) => crossPool && linked(node, m)).map(bandwidth));
        fabricFactor = Math.min(1, bottleneck / (peers.length * (collectives ? 190_000 : 310_000)));
        if (collectives) fabricFactor *= 0.95;
      }
      return output(node) * (0.55 + 0.45 * Math.min(1, feed / 420_000)) *
        (0.5 + 0.5 * fit) * hostFactor * packageFactor * fabricFactor;
    });
    return Math.max(0, ...nodes.map((node) =>
      nodes.reduce((sum, peer, i) => sum + (linked(node, peer) ? rates[i]! : 0), 0)));
  }

  function inference(state: GameState, cpus: LayoutModule[], accelerators: LayoutModule[], jobs: number, memory: number) {
    const edges = accelerators.filter((m) => m.def.tags.includes('low-latency'));
    const offload = has(state, 'ch5-network-offload') ? withTag('dpu') : [];
    const caches = has(state, 'ch5-kv-cache') ? withTag('cache') : [];
    const capacity = caches.filter((m) => [...edges, ...cpus].some((host) => linked(host, m)))
      .reduce((sum, m) => sum + m.def.stats.memory!, 0);
    const cacheHit = Math.min(1, capacity / (memory * jobs));
    const rate = (m: LayoutModule, fraction: number) =>
      output(m) * fraction * (0.8 + 0.2 * Math.min(1, offload.filter((dpu) => linked(m, dpu))
        .reduce((sum, dpu) => sum + bandwidth(dpu), 0) / 260_000));
    const base = cpus.reduce((sum, m) => sum + rate(m, 0.65), 0) +
      accelerators.reduce((sum, m) => sum + rate(m, edges.includes(m) ? 1 : 0.16), 0);
    const small = policy(state, 'ch5-inference-p95');
    const batch = jobs > 1 && policy(state, 'ch5-inference-concurrency');
    // Service + queue time for a representative tail request under the chosen scheduler.
    const p95 = 120_000_000 * jobs / Math.max(1, base * (1 + cacheHit * 0.45)) *
      (small ? 0.45 : batch ? 1.65 : 1);
    return { p95, rate: base * (1 + cacheHit * 0.45) * (small ? 0.8 : batch ? 1.35 : 1) };
  }

  function rate(state: GameState, kind: 'training' | 'inference', memory: number, jobs: number, strict: boolean, latency: boolean) {
    const powered = sample.layout.filter((m) => output(m) > 0 && !m.def.tags.includes('dedicated-compute'));
    const accelerators = powered.filter((m) => m.def.chapter === 5 && m.def.tags.includes('accelerator'));
    const cpus = powered.filter((m) => !accelerators.includes(m));
    const total = powered.reduce((sum, m) => sum + output(m), 0);
    if (kind === 'inference') {
      const result = inference(state, cpus, accelerators, jobs, memory);
      if (has(state, 'ch5-inference-p95')) {
        const config = chapter(state);
        config.p95Sec = Math.max(config.p95Sec ?? 0, result.p95);
      }
      return total > 0 ? result.rate / total * (latency ? Math.min(1, 5 / result.p95) : 1) : 0;
    }

    const base = cpus.reduce((sum, m) => sum + output(m) * (strict ? 1 : 0.7), 0);
    const nodes = accelerators.filter((m) => !m.def.tags.includes('inference'));
    const accelerated = training(state, nodes, memory);
    const mixed = policy(state, 'ch5-mixed-precision');
    const useful = strict ? (base + accelerated * 0.4) * (mixed ? 0.65 : 1) :
      base + accelerated * (mixed ? 1.35 : 1);
    return total > 0 ? useful / total : 0;
  }

  return {
    observe(sampled: ModulePerformance) { sample = sampled; },
    adjustShare(state: GameState, task: TaskDef, stage: StageSnapshot, share: number, jobs: number) {
      const kind = workload(task);
      if (!kind || share <= 0) return share;
      if (readChapter(state)?.downtimeSec) return 0;
      const strict = ['report', 'data-pipeline', 'hbm-bandwidth', 'chiplet-bandwidth'].includes(stage.id);
      return share * rate(state, kind, stage.memory, jobs, strict,
        task.tags.includes('latency') && stage.id !== 'report');
    },
    benchmarkThroughput(state: GameState, memory: number, flops: number) {
      return flops * rate(state, 'training', memory, 1, false, false);
    },
  };
}
