import { CH2_WORKLOAD_SUITE } from '../../../content/ch2/goals';
import type { ModuleDef, ModuleStats, TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { BenchmarkState } from '../benchmark';
import { playerEraId } from '../campaign/state';
import type { Connectivity, HardwareState, LayoutModule } from '../hardware';
import type { ModulePerformance } from '../hardware/physics';
import { HW_TUNING } from '../hardware/tuning';
import { readTaskState, type StageSnapshot } from '../tasks';
import { readCh2State, selectedIsa } from './state';

const SUITE_MEMORY = 2_097_152; // CAD working set

export type HasFeature = (state: GameState, feature: string) => boolean;

export function ch2HardwareStats(state: GameState, def: ModuleDef, base: ModuleStats) {
  const stats = { ...base };
  if (def.chapter !== 2) return stats;
  // Keep the memory stat in content as device capacity. Cache and HDD do not supply ordinary RAM.
  if (def.tags.includes('cache') || def.tags.includes('hdd')) stats.memory = 0;
  if (def.tags.includes('exclusive-isa') && def.unlockedBy !== selectedIsa(state)) stats.compute = 0;
  return stats;
}

interface WorkloadHardware {
  totalCompute: number;
  incompatibleCompute: number;
  ram: number;
  cache: number;
  disk: number;
  diskBandwidth: number;
  primaryEthernet: number;
  ethernet: number;
  cad: boolean;
}

export function createCh2Workloads(tasks: readonly TaskDef[], connectivity: Connectivity, has: HasFeature) {
  const networkTasks = new Set(tasks.filter(({ id, tags }) => id.startsWith('ch2-') && tags.includes('NETWORK')).map(({ id }) => id));
  // Derived from the current physics tick and rebuilt on load.
  let observed: ModulePerformance;
  let summary: WorkloadHardware | undefined;

  function summarize(): WorkloadHardware {
    if (summary) return summary;
    const data: WorkloadHardware = {
      totalCompute: 0, incompatibleCompute: 0, ram: 0, cache: 0, disk: 0, diskBandwidth: 0,
      primaryEthernet: 0, ethernet: 0, cad: false,
    };
    const cpus = observed.layout.filter((module) => {
      if (module.def.tags.includes('dedicated-compute')) return false;
      const flops = observed.compute[module.index]!;
      data.totalCompute += flops;
      if (module.def.chapter === 2 && module.def.tags.some((tag) => tag === 'risc' || tag === '32bit')) {
        data.incompatibleCompute += flops;
      }
      return flops > 0;
    });
    const reachable = (module: LayoutModule) => cpus.some((cpu) => Number.isFinite(connectivity.dataDistance(cpu, module)));
    let firstEthernet = true;
    for (const module of observed.layout) {
      const { def, stats, index } = module;
      const power = observed.power[index]!;
      const online = power >= HW_TUNING.memory.minPowerFactor && reachable(module);
      if (online && !def.tags.includes('storage') && !def.tags.includes('dedicated-compute')) data.ram += stats.memory ?? 0;
      if (def.chapter !== 2) continue;
      if (def.tags.includes('ethernet')) {
        const bandwidth = online ? (stats.bandwidth ?? 0) * power : 0;
        if (firstEthernet) data.primaryEthernet = bandwidth;
        firstEthernet = false;
        data.ethernet += bandwidth;
      }
      if (!online) continue;
      if (def.tags.includes('cache')) data.cache += def.stats.memory ?? 0;
      if (def.tags.includes('hdd')) {
        data.disk += def.stats.memory ?? 0;
        data.diskBandwidth += (stats.bandwidth ?? 0) * power;
      }
      if (def.tags.includes('workstation')) data.cad = true;
    }
    return summary = data;
  }

  function startError(state: GameState, id: string): string | undefined {
    if (id === CH2_WORKLOAD_SUITE && (playerEraId(state) !== 'ch2-g5' || !has(state, 'workload-suite'))) {
      return 'ch2.mechanics.error.suiteLocked';
    }
  }

  return {
    observePerformance(_state: GameState, performance: ModulePerformance) {
      observed = performance;
      summary = undefined;
    },
    adjustComputeShare(state: GameState, task: TaskDef, stage: StageSnapshot, share: number): number {
      if (share <= 0 || !task.id.startsWith('ch2-')) return share;
      const data = summarize();
      const settings = readCh2State(state);
      const hw = state.systems.hardware as HardwareState;
      if (task.tags.some((tag) => tag === 'OFFICE' || tag === 'SOFTWARE' || tag === 'ISA')) {
        const emulation = settings?.isaEmulation && has(state, 'isa-emulation') ? 0.45 : 0;
        share *= 1 - (1 - emulation) * data.incompatibleCompute / data.totalCompute;
      }
      const demand = Math.max(hw.inputs.memoryDemand, stage.memory);
      const shortfall = demand - data.ram;
      if (shortfall > 0 && data.ram > 0 && shortfall <= data.disk && data.diskBandwidth > 0 &&
        settings?.virtualMemory && has(state, 'virtual-memory')) {
        // Page faults spend time on disk proportional to the fraction outside physical RAM.
        const pagingCost = shortfall / demand * (18_000 / data.diskBandwidth);
        share /= hw.metrics.factors.memory * (1 + pagingCost);
      } else if (shortfall <= 0 && stage.memory > 0 && data.cache > 0 && has(state, 'cache-hierarchy') &&
        !task.tags.includes('DISK') && task.tags.some((tag) => tag === 'OFFICE' || tag === 'MEMORY' || tag === 'CAD')) {
        // A quarter of a reusable working set is hot. Large jobs still need physical RAM.
        share *= 1 + 0.35 * Math.min(1, data.cache / (stage.memory / 4));
      }
      if (networkTasks.has(task.id)) {
        const peers = readTaskState(state)?.active.filter(({ held, weight, taskId }) =>
          !held && weight > 0 && networkTasks.has(taskId)).length ?? 1;
        const packet = settings?.packetRouting && has(state, 'packet-routing');
        const bandwidth = packet ? data.ethernet : data.primaryEthernet;
        // Before Ethernet is available the job can run on a slow prototype link.
        share *= Math.min(1, 0.35 + bandwidth / (12_000 * Math.max(1, peers)) * 0.65) * (packet ? 0.8 : 1);
      }
      return share;
    },
    suiteInputs(state: GameState) {
      const bench = state.systems.benchmark as BenchmarkState | undefined;
      if (bench?.active?.id !== CH2_WORKLOAD_SUITE || startError(state, CH2_WORKLOAD_SUITE)) return;
      return { load: 1, memoryDemand: SUITE_MEMORY };
    },
    benchmarks: {
      startError,
      sampleError(state: GameState, id: string): string | undefined {
        if (id !== CH2_WORKLOAD_SUITE) return;
        return startError(state, id) ?? suiteHardwareError(summarize());
      },
    },
  };
}

function suiteHardwareError(data: WorkloadHardware): string | undefined {
  if (data.ram < SUITE_MEMORY) return 'ch2.mechanics.error.suiteMemory';
  if (data.ethernet <= 0) return 'ch2.mechanics.error.suiteNetwork';
  if (!data.cad) return 'ch2.mechanics.error.suiteCad';
}
