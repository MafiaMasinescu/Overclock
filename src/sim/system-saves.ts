import type { ModuleDef, TaskDef } from '../content/schema';
import { finite, integer, list, record, ref, requireSave } from './save-validation';
import type { GameState } from './state';
import { checkFit } from './systems/hardware/layout';
import { HW_TUNING } from './systems/hardware/tuning';
import type { HardwareState, PlacedModule } from './systems/hardware/types';
import { getContractDef, getOperatorCard, PROLOGUE_TUNING } from './systems/prologue/tuning';

type Fields = Record<string, unknown>;
type Ids = { has(id: string): boolean };

function section(state: GameState, id: string): Fields | undefined {
  if (Object.hasOwn(state.systems, id)) return record(state.systems[id], id);
}

function bools(r: Fields, keys: string[], path: string): void {
  for (const key of keys) requireSave(typeof r[key] === 'boolean', `${path}.${key}`);
}

function numbers(r: Fields, keys: string[], path: string, min = 0, max = Infinity): void {
  for (const key of keys) finite(r[key], `${path}.${key}`, min, max);
}

function refs(value: unknown, ids: Ids, path: string): void {
  for (const id of list(value, path)) ref(id, ids, path);
}

function pose(value: unknown, defs: ReadonlyMap<string, ModuleDef>, nextUid: number): PlacedModule {
  const m = record(value, 'module pose');
  return {
    uid: integer(m.uid, 'module.uid', 1, nextUid - 1),
    defId: ref(m.defId, defs, 'module.defId'),
    x: integer(m.x, 'module.x'),
    y: integer(m.y, 'module.y'),
    rot: integer(m.rot, 'module.rot', 0, 3),
  };
}

export function validateHardware(state: GameState, defs: ReadonlyMap<string, ModuleDef>): void {
  const hw = section(state, 'hardware');
  if (!hw) return;
  const w = integer(hw.w, 'hardware.w', 1);
  const h = integer(hw.h, 'hardware.h', 1);
  const temps = list(hw.temps, 'hardware.temps');
  requireSave(temps.length === w * h, 'hardware.temps length');
  finite(hw.ambientC, 'hardware.ambientC');
  for (const temp of temps) finite(temp, 'hardware.temps');
  const nextUid = integer(hw.nextUid, 'hardware.nextUid', 1);
  integer(hw.layoutRev, 'hardware.layoutRev');
  const modules = list(hw.modules, 'hardware.modules').map((m) => pose(m, defs, nextUid));
  requireSave(new Set(modules.map((m) => m.uid)).size === modules.length, 'duplicate module uid');
  const layout = { w, h, modules } as HardwareState;
  for (const m of modules) {
    requireSave(checkFit(layout, defs, defs.get(m.defId)!, m.x, m.y, m.rot, m.uid).ok, 'module footprint');
  }
  requireSave(['eco', 'balanced', 'boost', 'manual'].includes(hw.profile as string), 'hardware.profile');
  const manual = record(hw.manual, 'hardware.manual');
  finite(manual.freq, 'hardware.manual.freq', HW_TUNING.manualFreq.min, HW_TUNING.manualFreq.max);
  finite(manual.volt, 'hardware.manual.volt', HW_TUNING.manualVolt.min, HW_TUNING.manualVolt.max);
  bools(hw, ['offline', 'thermalProtection'], 'hardware');
  finite(hw.shutdownTimer, 'hardware.shutdownTimer', 0, HW_TUNING.thermal.shutdownSeconds);
  const inputs = record(hw.inputs, 'hardware.inputs');
  finite(inputs.load, 'hardware.inputs.load', 0, 1);
  finite(inputs.memoryDemand, 'hardware.inputs.memoryDemand', 0);
  const metrics = record(hw.metrics, 'hardware.metrics');
  numbers(metrics, ['theoreticalFlops', 'usefulFlops', 'powerSupplyW', 'powerDemandW', 'freq', 'volt'], 'hardware.metrics');
  numbers(metrics, ['maxTempC', 'avgTempC'], 'hardware.metrics', -Infinity);
  const factors = ['power', 'thermal', 'memory', 'interconnect', 'stability'];
  numbers(record(metrics.factors, 'hardware.metrics.factors'), factors, 'hardware.metrics.factors', 0, 1);
  requireSave(metrics.limitingFactor === null || factors.includes(metrics.limitingFactor as string), 'hardware.metrics.limitingFactor');
  bools(metrics, ['offline'], 'hardware.metrics');
}

export function validateNetwork(state: GameState, defs: ReadonlyMap<string, ModuleDef>): void {
  const net = section(state, 'network');
  if (!net) return;
  const nextId = integer(net.nextId, 'network.nextId', 1);
  bools(net, ['autoRouting'], 'network');
  const hw = section(state, 'hardware');
  if (net.autoRoutingRev !== undefined) {
    integer(net.autoRoutingRev, 'network.autoRoutingRev', 0, integer(hw?.layoutRev, 'hardware.layoutRev'));
  }
  const installed = record(net.installed, 'network.installed');
  const ids = new Set<number>();
  for (const value of list(net.cables, 'network.cables')) {
    const cable = record(value, 'network cable');
    const id = integer(cable.id, 'cable.id', 1, nextId - 1);
    requireSave(!ids.has(id), 'duplicate cable id');
    ids.add(id);
    requireSave(cable.net === 'power' || cable.net === 'data', 'cable.net');
    const nextUid = integer(hw?.nextUid, 'hardware.nextUid', 1);
    const endpoints = [cable.from, cable.to].map((value) => {
      const port = record(value, 'cable endpoint');
      requireSave(['n', 'e', 's', 'w'].includes(port.side as string), 'cable endpoint side');
      return integer(port.uid, 'cable endpoint uid', 1, nextUid - 1);
    });
    requireSave(endpoints[0] !== endpoints[1], 'cable endpoints');
    const cells = list(cable.cells, 'cable.cells');
    requireSave(cells.length > 0, 'cable.cells length');
    const w = integer(hw?.w, 'hardware.w', 1);
    const h = integer(hw?.h, 'hardware.h', 1);
    for (const value of cells) {
      const cell = record(value, 'cable cell');
      integer(cell.x, 'cable cell.x', 0, w - 1);
      integer(cell.y, 'cable cell.y', 0, h - 1);
    }
    // Older layouts may have a route awaiting reconciliation after a module edit.
    if (installed[id] === undefined) continue;
    const route = record(installed[id], 'network.installed entry');
    requireSave(pose(route.from, defs, nextUid).uid === endpoints[0] &&
      pose(route.to, defs, nextUid).uid === endpoints[1], 'installed endpoints');
    finite(route.cost, 'installed cable cost', 0);
  }
  for (const id of Object.keys(installed)) requireSave(String(Number(id)) === id && ids.has(Number(id)), 'installed cable id');
}

export function validateTasks(state: GameState, defs: ReadonlyMap<string, TaskDef>, maxWeight: number): void {
  const ts = section(state, 'tasks');
  if (ts) {
    integer(ts.slots, 'tasks.slots');
    finite(ts.offerTimer, 'tasks.offerTimer', 0);
    bools(ts, ['started'], 'tasks');
    integer(ts.lastShutdownTick, 'tasks.lastShutdownTick', -1, state.tick);
    refs(ts.completed, defs, 'tasks.completed');
    refs(ts.refused, defs, 'tasks.refused');
    for (const [id, seconds] of Object.entries(record(ts.cooldowns, 'tasks.cooldowns'))) {
      ref(id, defs, 'tasks.cooldowns id');
      finite(seconds, 'tasks.cooldown', 0);
    }
    for (const value of list(ts.offers, 'tasks.offers')) {
      const offer = record(value, 'task offer');
      ref(offer.taskId, defs, 'offer.taskId');
      finite(offer.offeredAt, 'offer.offeredAt', 0, state.simSeconds);
    }
    for (const value of list(ts.active, 'tasks.active')) {
      const job = record(value, 'active task');
      ref(job.taskId, defs, 'active task.taskId');
      bools(job, ['held'], 'active task');
      finite(job.weight, 'task.weight', 0, maxWeight);
      const acceptedAt = finite(job.acceptedAt, 'task.acceptedAt', 0, state.simSeconds);
      if (job.deadlineAt !== null) finite(job.deadlineAt, 'task.deadlineAt', acceptedAt);
      finite(job.paid, 'task.paid', 0);
      const stages = list(job.stages, 'task.stages');
      const index = integer(job.stageIndex, 'task.stageIndex', 0, stages.length - 1);
      for (const value of stages) {
        const stage = record(value, 'task stage');
        requireSave(typeof stage.id === 'string', 'task stage.id');
        requireSave(finite(stage.work, 'task stage.work', 0) > 0, 'task stage.work');
        numbers(stage, ['minCompute', 'memory'], 'task stage');
      }
      finite(job.stageProgress, 'task.stageProgress', 0, (stages[index] as Fields).work as number);
    }
  }
  const evidence = section(state, 'evidence');
  if (evidence) {
    const ids = new Set([...defs.values()].flatMap((def) => def.grantsEvidence ?? []));
    refs(evidence.owned, ids, 'evidence.owned');
  }
}

export function validateResearch(state: GameState, defs: Ids): void {
  const rs = section(state, 'research');
  if (!rs) return;
  refs(rs.completed, defs, 'research.completed');
  finite(rs.computeFactor, 'research.computeFactor', 0);
  for (const value of list(rs.active, 'research.active')) {
    const job = record(value, 'research job');
    ref(job.id, defs, 'research job.id');
    finite(job.progressSec, 'research.progressSec', 0);
  }
  if (rs.respec !== null) {
    const respec = record(rs.respec, 'research.respec');
    ref(respec.id, defs, 'research.respec.id');
    finite(respec.remainingSec, 'research.respec.remainingSec', 0);
  }
  for (const value of list(rs.respecHistory, 'research.respecHistory')) {
    const entry = record(value, 'research respec history');
    ref(entry.id, defs, 'research respec id');
    integer(entry.tick, 'research respec tick', 0, state.tick);
  }
  for (const [id, count] of Object.entries(record(rs.diagnosticData, 'research.diagnosticData'))) {
    ref(id, defs, 'research diagnostic id');
    integer(count, 'research diagnostic count');
  }
  if (rs.diagnosticReserve !== undefined) integer(rs.diagnosticReserve, 'research.diagnosticReserve');
}

export function validateBenchmarks(state: GameState, defs: Ids): void {
  const bench = section(state, 'benchmark');
  if (!bench) return;
  refs(bench.certified, defs, 'benchmark.certified');
  if (bench.active !== null) {
    const active = record(bench.active, 'benchmark.active');
    ref(active.id, defs, 'benchmark.active.id');
    const samples = integer(active.samples, 'benchmark.samples');
    numbers(active, ['elapsedSec', 'usefulFlops', 'stability'], 'benchmark.active');
    // Version 1 previously serialized the initial -Infinity to null.
    if (samples > 0 || active.maxTempC !== null) finite(active.maxTempC, 'benchmark.active.maxTempC');
  }
  for (const value of list(bench.history, 'benchmark.history')) {
    const result = record(value, 'benchmark result');
    ref(result.id, defs, 'benchmark result.id');
    bools(result, ['passed'], 'benchmark result');
    numbers(result, ['elapsedSec', 'avgUsefulFlops', 'avgStability'], 'benchmark result');
    finite(result.maxTempC, 'benchmark result.maxTempC');
    for (const reason of list(result.reasons, 'benchmark result.reasons')) {
      requireSave(typeof reason === 'string', 'benchmark reason');
    }
  }
}

export function validatePrologue(state: GameState): void {
  const p = section(state, 'prologue');
  if (!p) return;
  requireSave(p.phase === 'room' || p.phase === 'machine' || p.phase === 'skipped', 'prologue.phase');
  bools(p, ['roomPaused', 'unpaid'], 'prologue');
  numbers(p, ['elapsed', 'bottleneckSince', 'metricsAt'], 'prologue');
  integer(p.deliveredTier, 'prologue.deliveredTier', 0, PROLOGUE_TUNING.finalTier);
  integer(p.calculators, 'prologue.calculators', 0, PROLOGUE_TUNING.calculator.prices.length);
  for (const key of ['machineArrivesAt', 'firstBottleneckAt']) {
    if (p[key] !== null) finite(p[key], `prologue.${key}`, 0);
  }
  const tabulator = record(p.tabulator, 'prologue.tabulator');
  bools(tabulator, ['owned'], 'prologue.tabulator');
  const stages = list(p.stages, 'prologue.stages');
  const expected: string[] = [...PROLOGUE_TUNING.baseStages];
  if (tabulator.owned) expected.splice(expected.indexOf(PROLOGUE_TUNING.tabulator.automatedStage), 0,
    PROLOGUE_TUNING.tabulator.punchStage);
  requireSave(stages.length === expected.length && stages.every((stage, i) => stage === expected[i]), 'prologue.stages');
  const stageIds = new Set([...expected, 'verify']);
  for (const key of ['bottleneckCandidate', 'bottleneckReported']) {
    if (p[key] !== null) ref(p[key], stageIds, `prologue.${key}`);
  }
  const contracts = { has: (id: string) => getContractDef(id) !== undefined };
  refs(p.offers, contracts, 'prologue.offers');
  let rows = 0;
  if (p.contract !== null) {
    const c = record(p.contract, 'prologue.contract');
    const def = getContractDef(ref(c.id, contracts, 'prologue.contract.id'))!;
    rows = def.rows;
    requireSave(c.rows === rows && c.tier === def.tier, 'prologue contract dimensions');
    numbers(c, ['acceptedAt', 'deadlineAt'], 'prologue.contract');
    const cells = list(c.cells, 'prologue cells');
    requireSave(cells.length === rows, 'prologue cell rows');
    for (const value of cells) {
      const row = list(value, 'prologue cell row');
      requireSave(row.length === stages.length, 'prologue cell row length');
      for (const cell of row) integer(cell, 'prologue cell', 0, 127);
    }
  }
  function checkWork(work: Fields, field: string): void {
    numbers(work, ['progress', 'need'], field);
    if (work.target === null) return;
    const target = record(work.target, `${field}.target`);
    requireSave(stages.includes(target.stage), `${field}.target.stage`);
    integer(target.row, `${field}.target.row`, 0, rows - 1);
    requireSave((work.need as number) > 0, `${field}.need`);
  }
  checkWork(tabulator, 'prologue.tabulator');
  for (const value of list(p.roster, 'prologue.roster')) {
    const op = record(value, 'prologue operator');
    requireSave(typeof op.id === 'string' && getOperatorCard(op.id), 'prologue operator id');
    bools(op, ['calculator'], 'prologue operator');
    if (op.post !== null) {
      const post = record(op.post, 'prologue operator post');
      requireSave(post.kind === 'work' || post.kind === 'check', 'prologue operator post kind');
      requireSave(stages.includes(post.stage) || (post.kind === 'work' && post.stage === 'any'), 'prologue operator post stage');
    }
    checkWork(op, 'prologue operator');
  }
  for (const value of list(p.deliveries, 'prologue.deliveries')) {
    const delivery = record(value, 'prologue delivery');
    ref(delivery.contractId, contracts, 'prologue delivery contract id');
    numbers(delivery, ['tier', 'at', 'payout', 'badRows', 'lateSeconds'], 'prologue delivery');
  }
  const stats = record(p.stats, 'prologue.stats');
  numbers(stats, ['rowsValidated', 'cellsDone', 'errorsMade', 'errorsCaught', 'cellsRedone', 'earned'], 'prologue.stats');
  finite(stats.wagesPaid, 'prologue.stats.wagesPaid');
  const windows = record(p.windows, 'prologue.windows');
  for (const key of ['rows', 'checks', 'caught']) {
    for (const time of list(windows[key], `prologue.windows.${key}`)) finite(time, 'prologue window time', 0);
  }
  const metrics = record(p.metrics, 'prologue.metrics');
  numbers(metrics, ['validRowsPerMinute', 'errorRate', 'errorRateSample'], 'prologue.metrics');
  bools(metrics, ['unpaid', 'errorRateReliable'], 'prologue.metrics');
  for (const key of ['projectedFinishAt', 'deadlineAt', 'slackSeconds']) {
    if (metrics[key] !== null) finite(metrics[key], `prologue.metrics.${key}`);
  }
  if (metrics.bottleneck !== null) ref(metrics.bottleneck, stageIds, 'prologue.metrics.bottleneck');
  for (const value of list(metrics.stages, 'prologue.metrics.stages')) {
    const entry = record(value, 'prologue stage metrics');
    ref(entry.stage, stageIds, 'prologue stage metrics id');
    numbers(entry, ['queue', 'working', 'remaining', 'capacity'], 'prologue stage metrics');
    if (entry.drainSeconds !== null) finite(entry.drainSeconds, 'prologue stage drainSeconds', 0);
  }
  if (p.phase === 'room') requireSave(p.result === null, 'prologue.result');
  else {
    const result = record(p.result, 'prologue.result');
    requireSave(result.outcome === p.phase, 'prologue result outcome');
    bools(result, ['operatorTeam', 'tabulator'], 'prologue result');
    numbers(result, ['operators', 'calculators', 'cashBonus'], 'prologue result');
  }
}
