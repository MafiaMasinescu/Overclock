import type { TaskDef } from '../../../content/schema';
import type { CommandHandlers, CommandResult } from '../../commands';
import { nextFloat } from '../../rng';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { salvageValue } from '../hardware/tuning';
import {
  fits, isCodeDistance, isRunKind, isTechnology, measure, QUANTUM_SYSTEM_ID, QUANTUM_TUNING as T,
  readQuantumState, runWork, technologyFor,
} from './model';
import type { QuantumLimit, QuantumMetrics, QuantumOptions, QuantumState } from './model';
import { knownIds } from '../../save-validation';

export { QUANTUM_SYSTEM_ID, QUANTUM_TUNING, readCoherenceHistory, readQuantumState } from './model';
export type {
  CoherenceSample, CoherenceZone, QubitTechnology, QuantumHost, QuantumLimit, QuantumMetrics, QuantumOptions, QuantumState, RunKind,
} from './model';

export interface QuantumThroughput {
  rate: number;
  limitingFactor: QuantumLimit | null;
}

const ok: CommandResult = { ok: true };
const error = (reason: string): CommandResult => ({ ok: false, error: 'quantum.error.' + reason });
const cell = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);
const stored = (state: GameState) => state.systems[QUANTUM_SYSTEM_ID] as QuantumState | undefined;

function isHybrid(def: TaskDef): boolean {
  const { tags } = def;
  return def.eraRange.from.startsWith('ch7-') && !tags.includes('CLASSICAL') && (
    tags.includes('QUANTUM') || tags.includes('HYBRID') || tags.includes('ERROR-CORRECTION')
  );
}

function bottleneck(classical: number, quantum: number, control: number): QuantumThroughput {
  if (classical <= quantum && classical <= control) return { rate: classical, limitingFactor: 'classical' };
  if (control <= quantum) return { rate: control, limitingFactor: 'control' };
  return { rate: quantum, limitingFactor: 'quantum' };
}

function losesCircuit(state: GameState, metrics: QuantumMetrics, dt: number): boolean {
  return metrics.zone === 'red' && dt > 0 &&
    nextFloat(state) < -Math.expm1(-T.redLossPerErrorSec * metrics.gateErrorRate * dt);
}

function awardCommissioningEvidence(state: GameState): string[] {
  const bag = (state.systems.evidence ??= { owned: [] }) as { owned: string[] };
  const evidence = ['evidence-coherence', 'evidence-ion-fidelity', 'evidence-classical-control']
    .filter((id) => !bag.owned.includes(id));
  bag.owned.push(...evidence);
  return evidence;
}

/**
 * Register after hardware and before tasks in Chapter 7 and the Epilog. Inject CH7_MODULES,
 * campaign-era and research placement checks, collected features/stat modifiers, and host metrics.
 * Host headroom is available supply minus classical demand in watts, and temperature is in kelvin.
 * Use the second canvas for new Ch7 placements. Guard research/start with isTechnologyResearchAllowed;
 * the research system's own respec handles releasing the previous exclusive node.
 */
export function createQuantumSystem(options: QuantumOptions): SimSystem & {
  isTechnologyResearchAllowed(state: GameState, researchId: string): boolean;
  /** Combine with the regular offer filter and check again at acceptance for existing offers. */
  canOfferTask(state: GameState, def: TaskDef): boolean;
  powerDemand(state: GameState): number;
  /** Pure rate for estimates. Share is the same normalized active weight used for classical allocation. */
  taskThroughput(state: GameState, def: TaskDef, classicalRate: number, share: number): QuantumThroughput;
  /** Call once per active task per tick after computing its classical stage rate (with economy modifiers).
   * Apply the resulting rate to progress. A lost circuit resets the current stage's progress;
   * earlier stages, payouts, and evidence retain their normal task lifecycle.
   */
  advanceTask(
    state: GameState, ctx: SimContext, def: TaskDef, classicalRate: number, share: number, dt: number,
  ): QuantumThroughput & { lostCircuit: boolean };
} {
  const defs = new Map(options.modules.map((def) => [def.id, def]));
  const feature = (state: GameState, id: string) => options.features(state).includes(id);

  function refresh(state: GameState, q: Omit<QuantumState, 'metrics'>): QuantumMetrics {
    return measure(state, q, defs, options, options.features(state), options.host(state));
  }

  function updateMetrics(q: QuantumState, metrics: QuantumMetrics, ctx: SimContext): void {
    if (metrics.telemetry && (metrics.zone !== q.metrics.zone || !q.metrics.telemetry)) {
      ctx.emit('quantum/coherence-zone', { zone: metrics.zone, coherence: metrics.coherence });
    }
    q.metrics = metrics;
  }

  function fresh(state: GameState): QuantumState {
    const q: Omit<QuantumState, 'metrics'> = {
      grid: { ...T.grid, modules: [], nextUid: 1 },
      technology: null, codeDistance: 1, history: [], historyCursor: 0,
      nextSampleAt: state.simSeconds, lastCircuitTick: -1, run: null,
    };
    return { ...q, metrics: refresh(state, q) };
  }

  const commands: CommandHandlers = {
    'quantum/place'(state, cmd, ctx) {
      const def = typeof cmd.defId === 'string' ? defs.get(cmd.defId) : undefined;
      const rot: unknown = cmd.rot === undefined ? 0 : cmd.rot;
      if (!def || !cell(cmd.x) || !cell(cmd.y) || !cell(rot) || rot < 0 || rot > 3 || (!def.rotatable && rot !== 0)) {
        return error('placement');
      }
      if (!options.canPlaceModule(state, def)) return error('locked');
      const q = stored(state) ?? fresh(state);
      if (q.run) return error('busy');
      const technology = technologyFor(def.id);
      if (technology && technology !== q.technology) return error('technology');
      const placed = { defId: def.id, uid: q.grid.nextUid, x: cmd.x, y: cmd.y, rot };
      if (!fits(q.grid, defs, placed) || placed.uid >= Number.MAX_SAFE_INTEGER) return error('placement');
      if (state.resources.cash < def.cost) return error('cash');
      q.grid.modules.push(placed);
      q.grid.nextUid++;
      state.resources.cash -= def.cost;
      ctx.recordCashFlow?.({ spent: def.cost });
      state.systems[QUANTUM_SYSTEM_ID] = q;
      updateMetrics(q, refresh(state, q), ctx);
      ctx.emit('quantum/placed', placed);
      return ok;
    },
    'quantum/remove'(state, cmd, ctx) {
      const q = stored(state);
      const placed = q?.grid.modules.find(({ uid }) => uid === cmd.uid);
      if (!q || !placed) return error('placement');
      if (q.run) return error('busy');
      q.grid.modules.splice(q.grid.modules.indexOf(placed), 1);
      const refund = salvageValue(defs.get(placed.defId)!.cost);
      state.resources.cash += refund;
      updateMetrics(q, refresh(state, q), ctx);
      ctx.emit('quantum/removed', { uid: placed.uid, refund });
      return ok;
    },
    'quantum/chooseTechnology'(state, cmd, ctx) {
      if (!feature(state, 'qubit-technology-choice')) return error('locked');
      const technology: unknown = cmd.technology;
      if (!isTechnology(technology)) return error('technology');
      const def = defs.get(T.technologies[technology].moduleId);
      if (!def) return error('technology');
      const q = stored(state) ?? fresh(state);
      if (q.run) return error('busy');
      if (q.technology === technology) return ok;
      const previous = q.technology;
      const cost = previous === null ? 0 : Math.ceil(def.cost * T.switchCostFraction);
      if (cost > 0 && state.resources.cash < cost) return error('cash');
      q.technology = technology;
      q.codeDistance = 1;
      updateMetrics(q, refresh(state, q), ctx);
      state.resources.cash -= cost;
      ctx.recordCashFlow?.({ spent: cost });
      state.systems[QUANTUM_SYSTEM_ID] = q;
      ctx.emit('quantum/technology-chosen', { technology: q.technology, previous, cost });
      return ok;
    },
    'quantum/setCodeDistance'(state, cmd, ctx) {
      if (!feature(state, 'quantum-error-correction')) return error('locked');
      if (!isCodeDistance(cmd.distance)) return error('codeDistance');
      const q = stored(state);
      if (!q || q.technology === null) return error('technology');
      if (q.run) return error('busy');
      if (q.codeDistance !== cmd.distance) {
        q.codeDistance = cmd.distance;
        updateMetrics(q, refresh(state, q), ctx);
        ctx.emit('quantum/code-distance-set', { distance: cmd.distance });
      }
      return ok;
    },
    'quantum/run'(state, cmd, ctx) {
      const kind: unknown = cmd.kind === undefined ? 'circuit' : cmd.kind;
      if (!isRunKind(kind)) return error('runKind');
      const q = stored(state);
      if (!q || q.technology === null || !feature(state, 'qubit-technology-choice')) return error('technology');
      if (q.run) return error('busy');
      const host = options.host(state);
      const metrics = measure(state, q, defs, options, options.features(state), host);
      const classical = Math.max(0, host.usefulFlops) / T.flopsPerWork;
      const quantum = kind === 'commissioning' ? T.commissioning.referenceWorkPerSec : metrics.quantumWorkPerSec;
      const throughput = bottleneck(classical, quantum, metrics.controlWorkPerSec);
      if (throughput.rate <= 0) return error('noThroughput');
      updateMetrics(q, metrics, ctx);
      q.run = { kind, progress: 0, limitingFactor: throughput.limitingFactor };
      ctx.emit('quantum/run-started', { kind });
      return ok;
    },
    'quantum/cancel'(state, _cmd, ctx) {
      const q = stored(state);
      if (!q?.run) return error('noRun');
      ctx.emit('quantum/run-cancelled', { kind: q.run.kind });
      q.run = null;
      return ok;
    },
  };
  for (const [type, handle] of Object.entries(commands)) {
    if (type !== 'quantum/remove' && type !== 'quantum/cancel') {
      commands[type] = (state, cmd, ctx) => feature(state, 'quantum-canvas') ? handle(state, cmd, ctx) : error('locked');
    }
  }

  function canOfferTask(state: GameState, def: TaskDef): boolean {
    if (def.tags.includes('POST-QUANTUM')) return feature(state, 'post-quantum-migration');
    if (def.tags.includes('LANDauer')) return feature(state, 'landauer-validation');
    return true;
  }

  function taskThroughput(state: GameState, def: TaskDef, classicalRate: number, share: number): QuantumThroughput {
    const q = readQuantumState(state);
    if (!canOfferTask(state, def)) return { rate: 0, limitingFactor: isHybrid(def) ? 'quantum' : 'classical' };
    if (def.tags.includes('LANDauer') && !q?.metrics.landauer?.heatBalanced) return { rate: 0, limitingFactor: 'control' };
    if (!isHybrid(def)) return { rate: classicalRate, limitingFactor: null };
    if (!q || !feature(state, 'quantum-canvas') || q.run?.kind === 'circuit' || q.lastCircuitTick === state.tick) {
      return { rate: 0, limitingFactor: 'quantum' };
    }
    if (def.tags.includes('FAULT-TOLERANT') && q.metrics.logicalQubits === 0) {
      return { rate: 0, limitingFactor: 'quantum' };
    }
    const isChemistry = def.tags.includes('CHEMISTRY') && feature(state, 'quantum-chemistry-workload');
    const isOptimization = def.tags.includes('OPTIMIZATION') && feature(state, 'quantum-optimization-workload');
    const boost = isChemistry || isOptimization ? T.workloadGain : 1;
    const availableShare = Math.min(1, Math.max(0, share));
    const network = def.tags.includes('NETWORK') ? q.metrics.networkWorkPerSec : 0;
    const quantum = (q.metrics.quantumWorkPerSec + network) * availableShare * boost;
    const control = q.metrics.controlWorkPerSec * availableShare;
    return bottleneck(classicalRate, quantum, control);
  }

  return {
    id: QUANTUM_SYSTEM_ID,
    commands,
    isTechnologyResearchAllowed(state, researchId) {
    const def = options.modules.find((module) => module.unlockedBy === researchId && technologyFor(module.id));
      return def === undefined || readQuantumState(state)?.technology === technologyFor(def.id);
    },
    canOfferTask,
    powerDemand(state) {
      const q = readQuantumState(state);
      return q ? refresh(state, q).powerDemandW : 0;
    },
    taskThroughput,
    advanceTask(state, ctx, def, classicalRate, share, dt) {
      const throughput = taskThroughput(state, def, classicalRate, share);
      const q = readQuantumState(state);
      if (q && isHybrid(def) && throughput.rate > 0 && !options.preventCircuitLoss?.(state) && losesCircuit(state, q.metrics, dt)) {
        ctx.emit('quantum/run-lost', { taskId: def.id, zone: q.metrics.zone });
        return { ...throughput, rate: 0, lostCircuit: true };
      }
      return { ...throughput, lostCircuit: false };
    },
    validateSave(state) {
      const q = readQuantumState(state);
      if (!q) return;
      knownIds(q.grid.modules.map((module) => module.defId), defs, 'quantum.grid');
      knownIds(q.technology === null ? [] : [q.technology], new Set(Object.keys(T.technologies)), 'quantum.technology');
    },
    step(state, ctx, dt) {
      let q = stored(state);
      const features = options.features(state);
      if (!q) {
        if (!features.includes('quantum-canvas')) return;
        q = fresh(state);
        state.systems[QUANTUM_SYSTEM_ID] = q;
      }
      const host = options.host(state);
      const metrics = measure(state, q, defs, options, features, host);
      updateMetrics(q, metrics, ctx);
      if (metrics.telemetry && dt > 0 && state.simSeconds >= q.nextSampleAt) {
        const sample = { tick: state.tick, coherence: metrics.coherence, zone: metrics.zone };
        if (q.history.length < T.historySize) q.history.push(sample);
        else {
          q.history[q.historyCursor] = sample;
          q.historyCursor = (q.historyCursor + 1) % T.historySize;
        }
        q.nextSampleAt = state.simSeconds + T.sampleSec;
      }
      const run = q.run;
      if (!run || dt <= 0) return;
      const isCircuit = run.kind === 'circuit';
      if (isCircuit) q.lastCircuitTick = state.tick;
      const throughput = bottleneck(Math.max(0, host.usefulFlops) / T.flopsPerWork,
        isCircuit ? metrics.quantumWorkPerSec : T.commissioning.referenceWorkPerSec, metrics.controlWorkPerSec);
      run.limitingFactor = throughput.limitingFactor;
      if (throughput.rate <= 0) return;
      if (isCircuit && !options.preventCircuitLoss?.(state) && losesCircuit(state, metrics, dt)) {
        ctx.emit('quantum/run-lost', { kind: run.kind, zone: metrics.zone });
        q.run = null;
      } else {
        run.progress += throughput.rate * dt;
        if (run.progress >= runWork(run.kind)) {
          const evidence = isCircuit ? [] : awardCommissioningEvidence(state);
          ctx.emit('quantum/run-completed', { kind: run.kind, evidence });
          q.run = null;
        }
      }
    },
  };
}
