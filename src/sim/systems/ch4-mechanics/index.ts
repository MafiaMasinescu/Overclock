import type { ModuleDef, ModuleStats, TaskDef } from '../../../content/schema';
import { CH4_TASKS } from '../../../content/ch4/tasks';
import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import { playerEraId } from '../campaign';
import { footprintDistance, resolveProfile, type Connectivity, type HardwareInputs, type HardwareState, type LayoutModule } from '../hardware';
import { nominalPowerW, type ModulePerformance } from '../hardware/physics';
import { HW_TUNING } from '../hardware/tuning';
import type { BenchmarkState } from '../benchmark';
import { readResearchState } from '../research';
import { readTaskState, TASK_TUNING, type StageSnapshot } from '../tasks';
import { snapshotStages } from '../tasks/state';
import { chapter, hardware, ID, readChapter, type HasFeature } from './state';
import { coreUtilization, createWorkloads, flexible, peakGrid, serialFraction } from './workloads';

const SITE_COST = 20_000;
const HALF_SUITE_SEC = 7.5;
const SUITE = { id: 'ch4-workload-suite', durationSec: 2 * HALF_SUITE_SEC, forbidShutdown: true };
const suiteJobs = CH4_TASKS.filter(({ id }) => id === 'ch4-thread-benchmark' || id === 'ch4-memory-contention')
  .map((task) => ({ task, stage: snapshotStages(task)[0]! }));
const toggles = ['thermal-frequency-governor', 'mapreduce', 'dynamic-placement', 'dvfs', 'carbon-aware-scheduling'];

export function createCh4Mechanics(tasks: readonly TaskDef[], modules: ReadonlyMap<string, ModuleDef>, network: Connectivity, has: HasFeature) {
  const defs = new Map(tasks.map((def) => [def.id, def]));
  let sample: ModulePerformance;
  const remote = (state: GameState, module: LayoutModule, layout = sample.layout) => {
    const sites = readChapter(state)?.coldSites;
    if (!sites?.length || !has(state, 'site-portfolio')) return false;
    const pool = network.powerSupplyFor(module).pool;
    return pool >= 0 && layout.some((m) => sites.includes(m.uid) && network.powerSupplyFor(m).pool === pool);
  };
  const workloads = createWorkloads(defs, network, has, remote);
  const enabled = (state: GameState, feature: string) => !!readChapter(state)?.settings[feature] && has(state, feature);
  const deferWork = (state: GameState, task: TaskDef, stage: StageSnapshot) =>
    enabled(state, 'carbon-aware-scheduling') && peakGrid(state) && flexible(task, stage);
  const carbonWaiting = (state: GameState) => {
    if (!enabled(state, 'carbon-aware-scheduling') || !peakGrid(state)) return false;
    const running = readTaskState(state)?.active.filter((a) => !a.held && a.weight > 0) ?? [];
    return running.length > 0 && running.every((a) => flexible(defs.get(a.taskId)!, a.stages[a.stageIndex]!));
  };
  const miningQuote = (state: GameState) => peakGrid(state) ? 1.35 : 0.65;
  const gate = (feature: string, handler: CommandHandler): CommandHandler => (state, cmd, ctx) =>
    has(state, feature) ? handler(state, cmd, ctx) : { ok: false, error: 'ch4.error.locked' };

  const system: SimSystem = {
    id: ID,
    after: ['hardware'],
    commands: {
      'ch4/setPolicy': (state, { feature, enabled }) => {
        if (!toggles.includes(feature) || typeof enabled !== 'boolean') return { ok: false, error: 'ch4.error.policy' };
        if (!has(state, feature)) return { ok: false, error: 'ch4.error.locked' };
        chapter(state).settings[feature] = enabled;
        return { ok: true };
      },
      'ch4/setCloudMode': (state, { mode }) => {
        if (mode !== 'dedicated' && mode !== 'elastic' && mode !== 'containers') return { ok: false, error: 'ch4.error.policy' };
        if (!has(state, mode === 'containers' ? 'container-isolation' : 'elastic-cloud')) {
          return { ok: false, error: 'ch4.error.locked' };
        }
        chapter(state).cloud = mode;
        return { ok: true };
      },
      'ch4/profileTask': gate('serial-fraction', (state, { taskId }) => {
        const task = defs.get(taskId);
        if (!task) return { ok: false, error: 'ch4.error.task' };
        chapter(state).profile = { taskId: task.id, stages: snapshotStages(task).map((stage) => {
          const serial = serialFraction(task, stage);
          return { id: stage.id, serialFraction: serial, fourCoreSpeedup: 4 * coreUtilization(serial) };
        }) };
        return { ok: true };
      }),
      'ch4/commissionSite': gate('site-portfolio', (state, { uid }, ctx) => {
        const source = hardware(state).modules.find((m) => m.uid === uid);
        if (!source || !modules.get(source.defId)!.tags.includes('facility') ||
            !modules.get(source.defId)!.stats.powerSupply || readChapter(state)?.coldSites.includes(uid)) {
          return { ok: false, error: 'ch4.error.site' };
        }
        if (state.resources.cash < SITE_COST) return { ok: false, error: 'ch4.error.siteCost' };
        state.resources.cash -= SITE_COST;
        chapter(state).coldSites.push(uid);
        ctx.recordCashFlow?.({ spent: SITE_COST });
        return { ok: true };
      }),
    },
    step(state, _ctx, dt) {
      workloads.ageFlash(state, dt);
      const settings = readChapter(state);
      if (settings?.profile && !has(state, 'serial-fraction')) delete settings.profile;
      if (has(state, 'crypto-mining-market')) chapter(state).miningQuote = miningQuote(state);
      else if (settings?.miningQuote !== undefined) delete settings.miningQuote;
      if (!has(state, 'pue-telemetry')) {
        if (settings?.pue) delete settings.pue;
        return;
      }
      const { powerDemandW: facilityW, freq, volt, offline } = hardware(state).metrics;
      const itW = offline ? 0 : sample.layout.reduce((sum, { def, stats }) =>
        def.tags.some((tag) => tag === 'facility' || tag === 'cooling') || stats.powerSupply
          ? sum : sum + nominalPowerW(stats.powerDraw ?? 0, stats.compute ?? 0, freq * volt * volt), 0);
      chapter(state).pue = { itW, facilityW, ratio: itW > 0 ? facilityW / itW : null };
    },
  };

  function suiteError(state: GameState, id: string): string | undefined {
    if (id === SUITE.id && (!readResearchState(state).completed.includes('ch4-multicore-scheduling') || !playerEraId(state).startsWith('ch4-'))) {
      return 'ch4.error.locked';
    }
  }

  function suiteJob(state: GameState) {
    const active = (state.systems.benchmark as BenchmarkState | undefined)?.active;
    if (active?.id === SUITE.id && !suiteError(state, SUITE.id)) return suiteJobs[active.elapsedSec < HALF_SUITE_SEC ? 0 : 1]!;
  }

  return {
    system,
    benchmarkDefs: [SUITE],
    benchmarks: {
      startError: suiteError,
      sampleThroughput: workloads.benchmarkThroughput,
      sampleError(state: GameState, id: string) {
        const error = suiteError(state, id);
        if (error || id !== SUITE.id) return error;
        if (readTaskState(state)?.active.some((a) => !a.held && a.weight > 0)) return 'ch4.error.suiteBusy';
        const { task, stage } = suiteJob(state)!;
        const share = workloads.adjustShare(state, task, stage, hardware(state).metrics.usefulFlops / TASK_TUNING.flopsPerUnit);
        return share < stage.minCompute ? 'ch4.error.suiteThroughput' : undefined;
      },
    },
    stepInputs(state: GameState, inputs: HardwareInputs): HardwareInputs {
      const job = suiteJob(state);
      if (job) return { load: 1, memoryDemand: inputs.memoryDemand + job.stage.memory };
      return !(state.systems.benchmark as BenchmarkState | undefined)?.active && carbonWaiting(state)
        ? { load: 0, memoryDemand: 0, standby: true } : inputs;
    },
    observePerformance(performance: ModulePerformance) {
      sample = performance;
      workloads.observePerformance(performance);
    },
    modifyStats(def: ModuleDef, stats: ModuleStats): ModuleStats {
      // SSD capacity does not feed CPU working sets.
      if (def.chapter === 4 && def.tags.includes('flash')) return { ...stats, memory: 0 };
      return stats;
    },
    adjustShare: workloads.adjustShare,
    deferWork,
    effectiveProfile(state: GameState, hw: HardwareState) {
      const chosen = resolveProfile(hw.profile, hw.manual);
      const eco = HW_TUNING.profiles.eco;
      if (chosen.freq <= eco.freq) return chosen;
      if (enabled(state, 'thermal-frequency-governor') && hw.metrics.maxTempC >= HW_TUNING.thermal.fullBelowC - 5) return eco;
      const dvfs = enabled(state, 'dvfs');
      if ((state.systems.benchmark as BenchmarkState | undefined)?.active) return chosen;
      if (carbonWaiting(state)) return eco;
      const running = readTaskState(state)?.active.filter((a) => !a.held && a.weight > 0) ?? [];
      if (dvfs && (running.length === 0 || (running.length === 1 &&
          running[0]!.stages[running[0]!.stageIndex]!.minCompute < defs.get(running[0]!.taskId)!.minCompute))) return eco;
      return chosen;
    },
    coolingFactor(state: GameState, cooler: LayoutModule, layout: readonly LayoutModule[], hw: HardwareState): number {
      // A commissioned power island has a colder intake, with a round-trip cost for network jobs.
      const coldSite = remote(state, cooler, layout);
      const base = coldSite ? 1.25 : 1;
      if (cooler.defId === 'ch4-free-cooling') {
        const intake = hw.ambientC + (peakGrid(state) ? 8 : -8) - (coldSite ? 8 : 0);
        return base * (has(state, 'ambient-free-cooling') && intake <= 24 ? 1 : 0.25);
      }
      if (cooler.defId === 'ch4-hot-cold-aisle') {
        // Both sides of the aisle must be occupied, with footprints flush against its edges.
        const racks = layout.filter((m) => m.stats.compute && footprintDistance(cooler, m) === 1);
        const horizontal = cooler.rot % 2 === 0;
        const inlet = racks.some((m) => horizontal ? m.x + m.w === cooler.x : m.y + m.h === cooler.y);
        const outlet = racks.some((m) => horizontal ? m.x === cooler.x + cooler.w : m.y === cooler.y + cooler.h);
        return base * (has(state, 'aisle-containment') && inlet && outlet ? 1 : 0.45);
      }
      return base;
    },
    canAccept: (state: GameState, def: TaskDef) => def.id !== 'ch4-mining-volatility' || has(state, 'crypto-mining-market'),
    marketFactor(state: GameState, def: TaskDef): number | undefined {
      if (def.id === 'ch4-mining-volatility' && has(state, 'crypto-mining-market')) return miningQuote(state);
    },
    energyPriceFactor: (state: GameState) => has(state, 'carbon-aware-scheduling') && playerEraId(state).startsWith('ch4-')
      ? (peakGrid(state) ? 1.4 : 0.7) : 1,
  };
}
