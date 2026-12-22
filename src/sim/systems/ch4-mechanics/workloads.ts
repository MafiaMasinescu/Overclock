import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { Connectivity, LayoutModule } from '../hardware';
import type { ModulePerformance } from '../hardware/physics';
import { HW_TUNING } from '../hardware/tuning';
import { readTaskState, type StageSnapshot } from '../tasks';
import { chapter, hardware, readChapter, type HasFeature } from './state';

const CORES = 4;
const FLASH_WRITE_LIFE_SEC = 240;
const ACCELERATOR_FEATURE: Readonly<Record<string, string>> = {
  'ch4-gpu-compute': 'gpgpu-workloads',
  'ch4-deep-learning-accelerator': 'deep-learning-workloads',
  'ch4-fpga-service': 'fpga-workloads',
};
const isFlashWrite = (stage: StageSnapshot) => stage.id === 'ingest' || stage.id === 'index';
const isAccelerator = (module: LayoutModule) => module.def.chapter === 4 && module.def.tags.includes('accelerator');

export function serialFraction(task: TaskDef, stage: StageSnapshot): number {
  if (['solve', 'kernels', 'train', 'map', 'reduce'].includes(stage.id)) return 0.1;
  return stage.id === 'main' && task.tags.includes('PARALLEL') ? 0.2 : 1;
}

// Amdahl's law, expressed as a fraction of the fully parallel hardware rate.
export const coreUtilization = (serial: number) => 1 / (1 + (CORES - 1) * serial);
export const peakGrid = (state: GameState) => state.tick % 600 < 300;
export const flexible = (task: TaskDef, stage: StageSnapshot) =>
  (task.tags.includes('MAPREDUCE') && stage.id !== 'shuffle') || (task.tags.includes('CARBON') && stage.id === 'shift');

export function createWorkloads(
  defs: ReadonlyMap<string, TaskDef>,
  network: Connectivity,
  has: HasFeature,
  remote: (state: GameState, module: LayoutModule) => boolean,
) {
  let sample: ModulePerformance;
  const output = (m: LayoutModule) => sample.compute[m.index]!;
  const linked = (a: LayoutModule, b: LayoutModule) => Number.isFinite(network.dataDistance(a, b));
  const online = (m: LayoutModule) => sample.power[m.index]! >= HW_TUNING.memory.minPowerFactor;
  const cpus = () => sample.layout.filter((m) =>
    output(m) > 0 && !m.def.tags.includes('dedicated-compute'));
  const peripheral = (id: string, hosts: LayoutModule[]) =>
    sample.layout.filter((m) => m.defId === id && online(m) && hosts.some((host) => linked(host, m)));
  const bandwidth = (m: LayoutModule) => (m.stats.bandwidth ?? 0) * sample.power[m.index]!;
  const running = (state: GameState) => readTaskState(state)?.active.filter((a) => !a.held && a.weight > 0) ?? [];

  function transferRate(state: GameState, m: LayoutModule, hosts: LayoutModule[]) {
    if (output(m) <= 0 || !has(state, ACCELERATOR_FEATURE[m.defId]!)) return 0;
    const distance = Math.min(...hosts.map((host) => network.dataDistance(host, m)));
    return output(m) * Math.min(1, bandwidth(m) / (75_000 * (1 + distance / 4))) * 0.9;
  }

  function acceleratorRate(m: LayoutModule, state: GameState, task: TaskDef, stage: StageSnapshot, hosts: LayoutModule[]) {
    const gpu = m.defId === 'ch4-gpu-compute';
    const dense = m.defId === 'ch4-deep-learning-accelerator';
    const supported = gpu
      ? stage.id === 'kernels' || stage.id === 'train' || task.tags.includes('CRYPTO')
      : dense
        ? stage.id === 'train' && task.tags.includes('DEEP-LEARNING')
        : stage.id === 'shift' || stage.id === 'relay' || task.tags.includes('VIDEO');
    if (!supported) return 0;
    const batchFit = dense || gpu ? Math.min(1, m.stats.memory! * 4 / stage.memory) : 1;
    return transferRate(state, m, hosts) * batchFit;
  }

  return {
    observePerformance(performance: ModulePerformance) {
      sample = performance;
    },
    benchmarkThroughput(state: GameState, id: string, flops: number) {
      if (!id.startsWith('ch4-g')) return flops;
      const hosts = cpus();
      return sample.layout.filter(isAccelerator).reduce((sum, m) => sum + transferRate(state, m, hosts), flops);
    },
    adjustShare(state: GameState, task: TaskDef, stage: StageSnapshot, share: number): number {
      if (share <= 0 || !sample.layout.some((m) => m.def.chapter === 4)) return share;
      if (task.id === 'ch4-mining-volatility' && !has(state, 'crypto-mining-market')) return 0;
      const hosts = cpus();
      const accelerators = sample.layout.filter(isAccelerator);
      const total = hosts.reduce((sum, m) => sum + output(m), 0);
      const scaled = has(state, 'multicore-scaling');
      const serial = serialFraction(task, stage);
      const networkJob = task.tags.includes('NETWORK') || task.tags.includes('CLOUD');
      const localOutput = (m: LayoutModule) => output(m) * (networkJob && remote(state, m) ? 0.85 : 1);
      let usable = hosts.reduce((sum, m) => {
        let rate = localOutput(m);
        if (m.defId === 'ch4-multicore-cpu') {
          const scheduler = scaled && peripheral('ch4-thread-scheduler', [m]).length > 0;
          const controller = scaled ? peripheral('ch4-memory-controller', [m]).reduce((bw, ram) => bw + bandwidth(ram), 0) : 0;
          const utilization = coreUtilization(scaled ? serial : 1);
          // Additional cores compete for RAM. A scheduler reduces synchronization overhead.
          rate *= 0.25 + (utilization - 0.25) *
            Math.min(1, (bandwidth(m) + controller) / 180_000) * (scheduler ? 0.95 : 0.8);
        }
        return sum + rate;
      }, 0);

      if (!task.id.startsWith('ch4-')) return share * usable / total;
      const accelerated = accelerators.reduce((sum, m) => sum + acceleratorRate(m, state, task, stage, hosts), 0);
      if (accelerated > 0) usable = usable * 0.9 + accelerated;

      if (task.tags.includes('SSD') && has(state, 'flash-storage')) {
        const writes = isFlashWrite(stage);
        const devices = peripheral(writes ? 'ch4-ssd-array' : 'ch4-flash-cache', hosts);
        if (!writes) devices.push(...peripheral('ch4-ssd-array', hosts));
        const flashWrites = readChapter(state)?.flashWrites;
        const io = devices.reduce((sum, m) => {
          const fit = Math.min(1, m.def.stats.memory! / stage.memory);
          return sum + bandwidth(m) * fit / (1 + (flashWrites?.[m.uid] ?? 0));
        }, 0);
        usable *= 1 + 0.45 * Math.min(1, io / 160_000);
      }

      if (task.tags.includes('MOBILE') && has(state, 'mobile-clients')) {
        const gateways = hosts.filter(({ defId }) => defId === 'ch4-mobile-gateway');
        const clients = hosts.filter((m) => m.defId === 'ch4-arm-soc' && gateways.some((g) => linked(g, m)));
        const edge = clients.reduce((sum, m) => sum + output(m), 0);
        // Local collection saves round trips. Relaying remains limited by the gateway uplink.
        const gatewayBw = gateways.reduce((sum, m) => sum + bandwidth(m), 0);
        usable += stage.id === 'collect' ? edge * 0.8 : Math.min(edge, gatewayBw * HW_TUNING.flopsPerComputeUnit) * 0.3;
      }

      if (task.tags.includes('CLOUD') || task.tags.includes('VIDEO')) {
        const cloud = hosts.filter((m) => m.def.tags.includes('cloud'));
        const settings = readChapter(state);
        const defaultHost = cloud[0];
        if (defaultHost) {
          const capacity = cloud.reduce((sum, m) => sum + localOutput(m), 0);
          // A service runs on one replica; migration consumes some of its throughput.
          const local = settings?.settings['dynamic-placement'] && has(state, 'dynamic-placement')
            ? Math.max(...cloud.map(localOutput)) * 0.9 : localOutput(defaultHost);
          const other = Math.max(0, usable - capacity);
          usable = other + local;
          const peers = running(state).length;
          if (settings?.cloud === 'elastic' && has(state, 'elastic-cloud') &&
              cloud.some(({ defId }) => defId === 'ch4-cloud-host')) {
            usable = other + capacity * (peers > 1 ? 0.45 : 0.85);
          }
          if (settings?.cloud === 'containers' && has(state, 'container-isolation') &&
              cloud.some(({ defId }) => defId === 'ch4-container-host')) {
            const sharedKernel = hardware(state).metrics.maxTempC >= HW_TUNING.thermal.fullBelowC ? 0.55 : 1.12;
            usable = other + local * (peers > 1 ? sharedKernel : 0.94);
          }
        }
      }

      if (task.tags.includes('MAPREDUCE') && readChapter(state)?.settings.mapreduce && has(state, 'mapreduce')) {
        const pool = hosts.find(({ defId }) => defId === 'ch4-mapreduce-pool');
        if (pool) {
          const workers = hosts.filter((m) => m !== pool && linked(pool, m));
          if (workers.length > 0) {
            const shuffle = Math.min(bandwidth(pool), ...workers.map(bandwidth));
            usable *= stage.id === 'shuffle' ? Math.min(1, shuffle / 180_000) : 1.35;
          }
        }
      }

      return share * usable / total;
    },
    ageFlash(state: GameState, dt: number) {
      if (!has(state, 'flash-storage') || hardware(state).offline ||
          !running(state).some((a) => defs.get(a.taskId)!.tags.includes('SSD') && isFlashWrite(a.stages[a.stageIndex]!))) return;
      for (const { uid } of peripheral('ch4-ssd-array', cpus())) {
        const wear = chapter(state).flashWrites;
        wear[uid] = (wear[uid] ?? 0) + dt / FLASH_WRITE_LIFE_SEC;
      }
    },
  };
}
