import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { Connectivity, HardwareState, LayoutModule } from '../hardware';
import type { ModulePerformance } from '../hardware/physics';
import { HW_TUNING } from '../hardware/tuning';
import { readTaskState, TASK_TUNING, type StageSnapshot } from '../tasks';
import { readSettings, type HasFeature } from './state';

export const GRAPHICS = 'ch3-3d-gpu';
export const CLUSTER = 'ch3-beowulf-node';
export const SMP = 'ch3-smp-server';
const HOST = 'ch3-virtualization-host';
const SAN_SWITCH = 'ch3-san-switch';
const SAN_ARRAY = 'ch3-san-array';
const VM_EFFICIENCY = 0.9;

function isIo({ tags }: TaskDef): boolean {
  return tags.includes('STORAGE') || tags.includes('IO') || tags.includes('GRID');
}

export function createCh3Workloads(tasks: readonly TaskDef[], connectivity: Connectivity, has: HasFeature) {
  const ioJobs = new Set(tasks.filter(isIo).map(({ id }) => id));
  let observed: ModulePerformance;
  const linked = (a: LayoutModule, b: LayoutModule) => Number.isFinite(connectivity.dataDistance(a, b));
  const online = (sample: ModulePerformance, index: number) => sample.power[index]! >= HW_TUNING.memory.minPowerFactor;
  const vmMode = (state: GameState) => readSettings(state)?.virtualization && has(state, 'virtualization');
  const vmRam = (sample: ModulePerformance) => Math.max(0, ...sample.layout
    .filter(({ defId, index }) => defId === HOST && online(sample, index) && sample.compute[index]! > 0)
    .map(({ stats }) => stats.memory ?? 0));

  function clusterOutput(nodes: readonly LayoutModule[], output: (node: LayoutModule) => number, parallel: boolean, scheduled: boolean) {
    let best = Math.max(...nodes.map(output));
    if (parallel) {
      for (const sw of observed.layout) {
        if (sw.defId !== 'ch3-ethernet-switch' || !online(observed, sw.index)) continue;
        const workers = nodes.filter((node) => linked(sw, node)).map(output);
        const leader = Math.max(0, ...workers);
        const remainder = workers.reduce((sum, flops) => sum + flops, 0) - leader;
        const efficiency = Math.min(1, sw.stats.bandwidth! * observed.power[sw.index]! / (20_000 * nodes.length));
        best = Math.max(best, leader + remainder * efficiency * (scheduled ? 0.9 : 0.55));
      }
    }
    return best * (parallel && scheduled ? 0.9 : 1);
  }

  function fabricBandwidth(cpus: readonly LayoutModule[], grid: boolean): number {
    let best = 0;
    for (const sw of observed.layout) {
      if (sw.defId !== SAN_SWITCH || !online(observed, sw.index) || !cpus.some((cpu) => linked(cpu, sw))) continue;
      let storage = 0;
      for (const disk of observed.layout) {
        if ((disk.defId === SAN_ARRAY || (!grid && disk.defId === 'ch3-raid-array')) &&
          online(observed, disk.index) && linked(sw, disk)) {
          storage += disk.stats.bandwidth! * observed.power[disk.index]!;
        }
      }
      best = Math.max(best, Math.min(storage, sw.stats.bandwidth! * observed.power[sw.index]!));
    }
    return best;
  }

  return {
    observePerformance(sample: ModulePerformance) {
      observed = sample;
    },
    adjustMemoryDemand(state: GameState, demand: number, sample: ModulePerformance): number {
      if (!vmMode(state) || demand === 0) return demand;
      const active = readTaskState(state)?.active.filter(({ held }) => !held) ?? [];
      if (active.length < 2) return demand;
      const smallest = Math.min(...active.map((task) => task.stages[task.stageIndex]!.memory));
      return demand - Math.min(demand, smallest / 2, vmRam(sample) / 2);
    },
    adjustComputeShare(state: GameState, task: TaskDef, stage: StageSnapshot, share: number, weight: number): number {
      if (weight === 0) return share;
      const hw = state.systems.hardware as HardwareState;
      if (hw.offline) return share;
      if (vmMode(state) && vmRam(observed) > 0) share *= VM_EFFICIENCY;
      if (!task.id.startsWith('ch3-')) return share;
      const output = (m: LayoutModule) => observed.compute[m.index]!;
      const cpus = observed.layout.filter((m) => m.defId !== GRAPHICS && output(m) > 0);
      const total = cpus.reduce((sum, cpu) => sum + output(cpu), 0);
      let usable = total;

      if (task.tags.includes('GRID')) {
        // A local batch can use one data island. Grid dispatch leases a shared uplink to reach the others.
        const local = Math.max(0, ...cpus.map((host) => cpus
          .filter((cpu) => linked(host, cpu)).reduce((sum, cpu) => sum + output(cpu), 0)));
        usable = local;
        if (readSettings(state)?.gridScheduling && has(state, 'grid-scheduling')) {
          const bandwidth = has(state, 'san-fabric') ? fabricBandwidth(cpus, true) : 0;
          const remote = Math.min(total - local, bandwidth * HW_TUNING.flopsPerComputeUnit / 2);
          if (remote > 0) usable = 0.85 * (local + remote);
        }
      } else {
        const nodes = cpus.filter(({ defId }) => defId === CLUSTER);
        if (nodes.length && has(state, 'cluster-computing')) {
          const scheduled = !!readSettings(state)?.clusterScheduling && has(state, 'cluster-scheduling');
          usable += clusterOutput(nodes, output, task.tags.includes('PARALLEL'), scheduled) -
            nodes.reduce((sum, cpu) => sum + output(cpu), 0);
        }
        if (task.tags.includes('TRANSACTION') && has(state, 'smp-shared-memory')) {
          const servers = cpus.filter(({ defId }) => defId === SMP);
          // A transaction uses one shared address space. Larger working sets contend for memory.
          const dedicated = Math.max(0, ...servers.map((cpu) =>
            output(cpu) * (stage.memory <= cpu.stats.memory! ? 1.15 : 0.65)));
          usable += dedicated - servers.reduce((sum, cpu) => sum + output(cpu), 0);
        }
      }

      if (total > 0) share *= usable / total;
      if (task.tags.includes('GRAPHICS') && has(state, 'graphics-acceleration')) {
        const graphics = observed.layout.filter((m) => m.defId === GRAPHICS && cpus.some((cpu) => linked(cpu, m)));
        share += graphics.reduce((sum, gpu) => sum + output(gpu), 0) * weight *
          hw.metrics.factors.memory / TASK_TUNING.flopsPerUnit;
      }
      if (isIo(task)) {
        const peers = readTaskState(state)!.active.filter(({ held, weight, taskId }) =>
          !held && weight > 0 && ioJobs.has(taskId)).length;
        const bandwidth = has(state, 'san-fabric') ? fabricBandwidth(cpus, false) : 0;
        share *= 0.65 + 0.35 * Math.min(1, bandwidth / (40_000 * peers));
      }
      return share;
    },
  };
}
