import type { ModuleDef, ModuleStats, TaskDef } from '../../../content/schema';
import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import type { Connectivity, HardwareInputs, HardwareState, LayoutModule } from '../hardware';
import type { BenchmarkState } from '../benchmark';
import type { ModulePerformance } from '../hardware/physics';
import { readResearchState } from '../research';
import { readTaskState, type StageSnapshot } from '../tasks';
import { createPowerBalance } from './power';
import { chapter, ID, POLICIES, readChapter, type HasFeature, type Policy, workload } from './state';
import { createWorkloads } from './workloads';

const COOLING_RESEARCH = ['ch5-direct-liquid', 'ch5-immersion-cooling'];
const AUDIT_FEE = 8_000;
const COMPLIANCE_FEE = 25_000;
const fail = (error: string) => ({ ok: false as const, error });

export function createCh5Mechanics(tasks: readonly TaskDef[], modules: ReadonlyMap<string, ModuleDef>,
  network: Connectivity, inEra: (state: GameState) => boolean, unlocked: HasFeature,
  activeEvent: (state: GameState) => string | undefined) {
  const defs = new Map(tasks.map((def) => [def.id, def]));
  const has: HasFeature = (state, feature) => inEra(state) && unlocked(state, feature);
  const policy = (state: GameState, feature: Policy) => readChapter(state)?.policies[feature] === true && has(state, feature);
  const workloads = createWorkloads(network, has, policy);
  let sample: ModulePerformance;
  let inferenceJobs = 0;

  const setPolicy: CommandHandler = (state, { feature, enabled }, ctx) => {
    if (typeof enabled !== 'boolean' || !POLICIES.includes(feature as Policy)) return fail('ch5.error.policy');
    const key = feature as Policy;
    if (!has(state, key)) return fail('ch5.error.locked');
    if (enabled && key === 'ch5-export-compliance' && !readChapter(state)?.policies[key]) {
      if (state.resources.cash < COMPLIANCE_FEE) return fail('ch5.error.complianceCash');
      state.resources.cash -= COMPLIANCE_FEE;
      ctx.recordCashFlow?.({ spent: COMPLIANCE_FEE });
    }
    const settings = chapter(state).policies;
    if (enabled) {
      settings[key] = true;
      if (key === 'ch5-inference-p95') delete settings['ch5-inference-concurrency'];
      if (key === 'ch5-inference-concurrency') delete settings['ch5-inference-p95'];
    } else delete settings[key];
    return { ok: true };
  };

  const audit: CommandHandler = (state, _cmd, ctx) => {
    if (!has(state, 'ch5-water-audit')) return fail('ch5.error.locked');
    const water = chapter(state).water;
    if (water.audited) return fail('ch5.error.audited');
    if (water.sampledSec < 30 || water.consumedL <= 0 || water.consumedL > water.drawnL * 0.6) return fail('ch5.error.water');
    if (state.resources.cash < AUDIT_FEE) return fail('ch5.error.cash');
    state.resources.cash -= AUDIT_FEE;
    state.resources.reputation += 2;
    water.audited = true;
    ctx.recordCashFlow?.({ spent: AUDIT_FEE });
    return { ok: true };
  };

  const system: SimSystem = {
    id: ID,
    after: ['hardware'],
    commands: { 'ch5/setPolicy': setPolicy, 'ch5/auditWater': audit },
    step(state, _ctx, dt) {
      const weights = { training: 0, inference: 0 };
      inferenceJobs = 0;
      for (const task of readTaskState(state)?.active ?? []) {
        if (task.held || task.weight <= 0) continue;
        const kind = workload(defs.get(task.taskId)!);
        if (!kind) continue;
        weights[kind] += task.weight;
        if (kind === 'inference') inferenceJobs++;
      }
      const saved = readChapter(state);
      if (saved) {
        saved.p95Sec = null;
        saved.downtimeSec = Math.max(0, saved.downtimeSec - dt);
      }
      if (weights.training || weights.inference) {
        const config = chapter(state);
        const mode = weights.training === weights.inference && config.mode ? config.mode :
          weights.training > weights.inference ? 'training' : 'inference';
        if (config.mode && config.mode !== mode) config.downtimeSec = has(state, 'ch5-model-ops') ? 1 : 6;
        config.mode = mode;
      }

      const hw = state.systems.hardware as HardwareState;
      if (hw.offline || !has(state, 'ch5-water-accounting')) return;
      let drawn = 0;
      let reclaimed = 0;
      let coolingOnline = false;
      for (const m of sample.layout) {
        const cooling = (m.stats.cooling ?? 0) * sample.power[m.index]! * dt;
        if (m.def.tags.includes('liquid')) drawn += cooling * 0.02;
        if (m.defId === 'ch5-water-reclaim') reclaimed += cooling * 0.04;
        else if (cooling > 0) coolingOnline = true;
      }
      const water = chapter(state).water;
      if (coolingOnline && hw.metrics.usefulFlops > 0 && (weights.training || weights.inference)) water.sampledSec += dt;
      water.drawnL += drawn;
      water.consumedL += drawn - Math.min(drawn * 0.8, reclaimed);
    },
  };

  const trainingMemory = defs.get('ch5-gpu-training-civ')?.memory;
  return {
    system,
    observe(sampled: ModulePerformance) {
      sample = sampled;
      workloads.observe(sampled);
    },
    adjustShare: (state: GameState, task: TaskDef, stage: StageSnapshot, share: number) =>
      inEra(state) ? workloads.adjustShare(state, task, stage, share, inferenceJobs) : share,
    benchmarkThroughput(state: GameState, id: string, flops: number) {
      return id === 'training-stability' && inEra(state) && trainingMemory && flops > 0
        ? workloads.benchmarkThroughput(state, trainingMemory, flops) : flops;
    },
    benchmarkInputs(state: GameState, inputs: HardwareInputs) {
      const active = (state.systems.benchmark as BenchmarkState | undefined)?.active;
      return trainingMemory && inEra(state) && active?.id === 'training-stability'
        ? { load: 1, memoryDemand: inputs.memoryDemand + trainingMemory } : inputs;
    },
    modifyStats(state: GameState, def: ModuleDef, stats: ModuleStats): ModuleStats {
      if (!inEra(state)) return stats;
      // Cache capacity is reserved for inference contexts. The DPU processes only network traffic.
      if (def.id === 'ch5-inference-cache') return { ...stats, memory: 0 };
      if (def.id === 'ch5-dpu') return { ...stats, compute: 0 };
      if (def.id === 'ch5-immersion-tank' || def.id === 'ch5-direct-liquid-cooling') {
        return readResearchState(state).completed.includes(def.unlockedBy!) ? stats : { ...stats, cooling: 0 };
      }
      return stats;
    },
    coolingFactor(state: GameState, cooler: LayoutModule) {
      return has(state, 'ch5-air-cooling-optimization') &&
        cooler.def.tags.some((tag) => tag === 'airflow' || tag === 'free-cooling') ? 1.3 : 1;
    },
    purchaseCost: (state: GameState, def: ModuleDef) =>
      def.cost * (def.tags.includes('hbm') && has(state, 'ch5-hbm-cost-discount') ? 0.92 : 1),
    marketFactor(state: GameState, def: TaskDef) {
      if (!workload(def) || activeEvent(state) !== 'ch5-export-controls') return;
      return policy(state, 'ch5-export-compliance') ? 0.9 : 0.7;
    },
    balancePower: createPowerBalance(network, has, policy, (state) => activeEvent(state) === 'ch5-grid-queue'),
    respecError(state: GameState, id: string) {
      if (COOLING_RESEARCH.includes(id) && (state.systems.hardware as HardwareState | undefined)?.modules.some(
        ({ defId }) => modules.get(defId)!.unlockedBy === id)) return 'ch5.error.installedCooling';
    },
  };
}
