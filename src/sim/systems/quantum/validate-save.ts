import type { QuantumModuleDef } from '../../../content/ch7/modules';
import { finite, integer, list, record, ref, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import type { PlacedModule } from '../hardware';
import {
  coherenceZone, fits, isCodeDistance, isRunKind, isTechnology, QUANTUM_SYSTEM_ID, QUANTUM_TUNING as T, runWork,
} from './model';

export function validateQuantumSave(state: GameState, defs: ReadonlyMap<string, QuantumModuleDef>): void {
  if (!Object.hasOwn(state.systems, QUANTUM_SYSTEM_ID)) return;
  const q = record(state.systems[QUANTUM_SYSTEM_ID], 'quantum');
  requireSave(q.technology === null || (isTechnology(q.technology) && defs.has(T.technologies[q.technology].moduleId)),
    'quantum.technology');
  requireSave(isCodeDistance(q.codeDistance) && (q.technology !== null || q.codeDistance === 1), 'quantum.codeDistance');

  const rawGrid = record(q.grid, 'quantum.grid');
  requireSave(rawGrid.w === T.grid.w && rawGrid.h === T.grid.h, 'quantum.grid size');
  const nextUid = integer(rawGrid.nextUid, 'quantum.grid.nextUid', 1);
  const placed: PlacedModule[] = [];
  const uids = new Set<number>();
  const modules = list(rawGrid.modules, 'quantum.grid.modules');
  requireSave(modules.length <= T.grid.w * T.grid.h, 'quantum.grid.modules length');
  for (const value of modules) {
    const raw = record(value, 'quantum module');
    const defId = ref(raw.defId, defs, 'quantum module.defId');
    const module = {
      uid: integer(raw.uid, 'quantum module.uid', 1, nextUid - 1),
      defId,
      x: integer(raw.x, 'quantum module.x', 0, T.grid.w - 1),
      y: integer(raw.y, 'quantum module.y', 0, T.grid.h - 1),
      rot: integer(raw.rot, 'quantum module.rot', 0, defs.get(defId)!.rotatable ? 3 : 0),
    };
    requireSave(!uids.has(module.uid), 'quantum module.uid duplicate');
    requireSave(fits({ ...T.grid, nextUid, modules: placed }, defs, module), 'quantum module footprint');
    placed.push(module);
    uids.add(module.uid);
  }

  const history = list(q.history, 'quantum.history');
  requireSave(history.length <= T.historySize, 'quantum.history length');
  const cursor = integer(q.historyCursor, 'quantum.historyCursor', 0, history.length === T.historySize ? T.historySize - 1 : 0);
  let latest = -1;
  for (let i = 0; i < history.length; i++) {
    const sample = record(history[(i + cursor) % history.length], 'quantum sample');
    latest = integer(sample.tick, 'quantum sample.tick', latest + 1, state.tick);
    const coherence = finite(sample.coherence, 'quantum sample.coherence', 0, 1);
    requireSave(sample.zone === coherenceZone(coherence), 'quantum sample.zone');
  }
  finite(q.nextSampleAt, 'quantum.nextSampleAt', 0, state.simSeconds + T.sampleSec);
  integer(q.lastCircuitTick, 'quantum.lastCircuitTick', -1, state.tick);

  const metrics = record(q.metrics, 'quantum.metrics');
  const physical = integer(metrics.physicalQubits, 'quantum.metrics.physicalQubits');
  const logical = integer(metrics.logicalQubits, 'quantum.metrics.logicalQubits', 0, physical);
  if (logical > 0) requireSave(q.codeDistance > 1 && logical === Math.floor(physical / (2 * q.codeDistance ** 2 - 1)),
    'quantum.metrics.logicalQubits');
  for (const key of ['coherence', 'gateErrorRate', 'connectivity', 'powerFraction']) {
    finite(metrics[key], 'quantum.metrics.' + key, 0, 1);
  }
  requireSave(metrics.zone === coherenceZone(metrics.coherence as number), 'quantum.metrics.zone');
  for (const key of ['coherenceTimeSec', 'gateRate', 'cryoLoadW', 'cryostatCapacityW', 'powerDemandW',
    'quantumWorkPerSec', 'controlWorkPerSec', 'networkWorkPerSec']) {
    finite(metrics[key], 'quantum.metrics.' + key, 0);
  }
  requireSave(typeof metrics.telemetry === 'boolean', 'quantum.metrics.telemetry');
  const seen = new Set<number>();
  const cryogenic = list(metrics.cryogenic, 'quantum.metrics.cryogenic');
  requireSave(cryogenic.length <= placed.length, 'quantum.metrics.cryogenic length');
  for (const value of cryogenic) {
    const part = record(value, 'quantum cryogenic part');
    const uid = integer(part.uid, 'quantum cryogenic part.uid');
    const module = placed.find((item) => item.uid === uid);
    requireSave(module && !seen.has(uid), 'quantum cryogenic part.uid');
    const def = defs.get(module.defId)!;
    requireSave(def.operatingTempK !== undefined || def.tags.includes('logical-qubit'), 'quantum cryogenic part module');
    seen.add(uid);
    finite(part.temperatureK, 'quantum cryogenic part.temperatureK', Number.MIN_VALUE);
  }

  if (metrics.landauer !== null) {
    const landauer = record(metrics.landauer, 'quantum.metrics.landauer');
    const minimum = finite(landauer.minimumJPerBit, 'quantum Landauer.minimumJPerBit', Number.MIN_VALUE);
    finite(landauer.measuredJPerBit, 'quantum Landauer.measuredJPerBit', minimum);
    requireSave(typeof landauer.heatBalanced === 'boolean', 'quantum Landauer.heatBalanced');
  }
  if (metrics.certification !== null) {
    const certification = record(metrics.certification, 'quantum.metrics.certification');
    requireSave(certification.physicalPerLogical === (logical === 0 ? null : physical / logical), 'quantum certification ratio');
    for (const key of ['stable', 'powerReserve', 'heatBalanced', 'passed']) {
      requireSave(typeof certification[key] === 'boolean', 'quantum certification.' + key);
    }
    const passed = certification.stable && certification.powerReserve && certification.heatBalanced &&
      logical > 0 && physical / logical <= T.certification.maxPhysicalPerLogical;
    requireSave(certification.passed === passed, 'quantum certification.passed');
  }

  if (q.run !== null) {
    const run = record(q.run, 'quantum.run');
    requireSave(isRunKind(run.kind) && q.technology !== null, 'quantum.run.kind');
    requireSave(finite(run.progress, 'quantum.run.progress', 0) < runWork(run.kind), 'quantum.run.progress');
    requireSave(run.limitingFactor === null || run.limitingFactor === 'classical' ||
      run.limitingFactor === 'quantum' || run.limitingFactor === 'control', 'quantum.run.limitingFactor');
  }
}
