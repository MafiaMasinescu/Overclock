import type { CommandHandler, CommandResult } from '../../commands';
import { nextFloat } from '../../rng';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { knownIds } from '../../save-validation';
import {
  BAD,
  CHECKED,
  CHECK_CLAIM,
  DONE,
  ERR,
  PENDING,
  REDO,
  STATUS_MASK,
  WORKING,
  collectRoots,
  depsBad,
  findReadyCell,
  findUncheckedCell,
  forwardClosure,
  getCell,
  insertStageColumn,
  makeCells,
  rowsBad,
  rowsVerified,
  setCell,
  status,
} from './cells';
import { computeMetrics } from './metrics';
import { catchChance, checkSeconds, errorChance, machineErrorChance, machineSeconds, workSeconds } from './rates';
import { contractsOfTier, getContractDef, getOperatorCard, PROLOGUE_TUNING } from './tuning';
import type { ContractDef } from './tuning';
import type {
  ContractState,
  ItemId,
  OperatorState,
  Post,
  PrologueCommand,
  PrologueState,
  StageId,
  Target,
} from './types';

const T = PROLOGUE_TUNING;
export const PROLOGUE_ID = 'prologue';

const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });

export function getPrologue(state: GameState): PrologueState | undefined {
  return state.systems[PROLOGUE_ID] as PrologueState | undefined;
}

function newOperator(id: string): OperatorState {
  return { id, post: null, calculator: false, target: null, progress: 0, need: 0 };
}

function createContract(def: ContractDef, now: number, stageCount: number): ContractState {
  return {
    id: def.id,
    tier: def.tier,
    rows: def.rows,
    acceptedAt: now,
    deadlineAt: now + def.deadlineSeconds,
    cells: makeCells(def.rows, stageCount),
  };
}

/** Creates the prologue state the first time anything touches it: the first small table and three operators. */
export function ensurePrologue(state: GameState, ctx: SimContext): PrologueState {
  const existing = getPrologue(state);
  if (existing) return existing;
  const first = getContractDef(T.firstContract);
  if (!first) throw new Error(`unknown first contract: ${T.firstContract}`);
  const p: PrologueState = {
    phase: 'room',
    roomPaused: false,
    elapsed: 0,
    stages: [...T.baseStages],
    roster: T.startingOperators.map(newOperator),
    calculators: 0,
    tabulator: { owned: false, target: null, progress: 0, need: 0 },
    contract: null,
    offers: [],
    deliveredTier: 0,
    deliveries: [],
    unpaid: false,
    machineArrivesAt: null,
    firstBottleneckAt: null,
    bottleneckCandidate: null,
    bottleneckSince: 0,
    bottleneckReported: null,
    windows: { rows: [], checks: [], caught: [] },
    stats: { rowsValidated: 0, cellsDone: 0, errorsMade: 0, errorsCaught: 0, cellsRedone: 0, wagesPaid: 0, earned: 0 },
    metrics: undefined as never,
    metricsAt: 0,
    result: null,
  };
  p.contract = createContract(first, 0, p.stages.length);
  p.metrics = computeMetrics(p);
  state.systems[PROLOGUE_ID] = p;
  state.resources.cash += T.startingCash;
  ctx.emit('prologue/started', { contractId: first.id });
  return p;
}

/** Items the player may buy right now (the price of the next unit is `itemPrice`). */
export function isUnlocked(p: PrologueState, item: ItemId): boolean {
  const reached = Math.max(p.deliveredTier, p.contract?.tier ?? 0);
  if (item === 'calculator') return p.firstBottleneckAt !== null || p.deliveredTier >= T.unlocks.calculatorDeliveredTier;
  return p.calculators > 0 || reached >= T.unlocks.tabulatorReachedTier;
}

/** Price of the next unit, or null when sold out. */
export function itemPrice(p: PrologueState, item: ItemId): number | null {
  if (item === 'tabulator') return p.tabulator.owned ? null : T.tabulator.price;
  return T.calculator.prices[p.calculators] ?? null;
}

export function refreshMetrics(p: PrologueState): void {
  p.metrics = computeMetrics(p);
  p.metricsAt = p.elapsed;
}

// --- targets -------------------------------------------------------------------------------------------------------

function sameTarget(t: Target | null, row: number, stage: StageId): boolean {
  return t !== null && t.row === row && t.stage === stage;
}

/** Drops whatever the operator was doing; a cell in progress goes back to pending, a claimed check is released. */
function releaseTarget(p: PrologueState, op: OperatorState): void {
  const c = p.contract;
  const t = op.target;
  if (c && t && op.post) {
    const k = p.stages.indexOf(t.stage);
    const v = getCell(c, t.row, k);
    if (k >= 0) {
      if (op.post.kind === 'work' && status(v) === WORKING) setCell(c, t.row, k, v & ~STATUS_MASK);
      else if (op.post.kind === 'check') setCell(c, t.row, k, v & ~CHECK_CLAIM);
    }
  }
  op.target = null;
  op.progress = 0;
  op.need = 0;
}

function releaseMachine(p: PrologueState): void {
  const c = p.contract;
  const t = p.tabulator.target;
  if (c && t) {
    const k = p.stages.indexOf(t.stage);
    const v = getCell(c, t.row, k);
    if (k >= 0 && status(v) === WORKING) setCell(c, t.row, k, v & ~STATUS_MASK);
  }
  p.tabulator.target = null;
  p.tabulator.progress = 0;
  p.tabulator.need = 0;
}

// --- work ----------------------------------------------------------------------------------------------------------

function claimWork(p: PrologueState, op: OperatorState, c: ContractState): void {
  const post = op.post;
  if (!post || post.kind !== 'work') return;
  const machineStage = p.tabulator.owned ? T.tabulator.automatedStage : null;
  let k = -1;
  let row = -1;
  if (post.stage === 'any') {
    // Floaters finish what is started: they prefer the latest stage that has something ready.
    for (let s = p.stages.length - 1; s >= 0 && row < 0; s--) {
      if (p.stages[s] === machineStage) continue;
      row = findReadyCell(c, p.stages, s);
      if (row >= 0) k = s;
    }
  } else if (post.stage !== machineStage) {
    k = p.stages.indexOf(post.stage);
    row = k >= 0 ? findReadyCell(c, p.stages, k) : -1;
  }
  if (row < 0 || k < 0) return;
  const stage = p.stages[k] as StageId;
  setCell(c, row, k, (getCell(c, row, k) & ~STATUS_MASK) | WORKING);
  op.target = { row, stage };
  op.progress = 0;
  op.need = workSeconds(p, op, stage, c.id);
}

function recordCell(p: PrologueState, err: boolean): void {
  p.stats.cellsDone += 1;
  if (err) p.stats.errorsMade += 1;
}

function finishWork(state: GameState, p: PrologueState, c: ContractState, target: Target, chance: number): void {
  const k = p.stages.indexOf(target.stage);
  if (k < 0 || status(getCell(c, target.row, k)) !== WORKING) return;
  const err = nextFloat(state) < chance;
  const bad = err || depsBad(c, p.stages, target.row, k);
  setCell(c, target.row, k, DONE | (err ? ERR : 0) | (bad ? BAD : 0));
  recordCell(p, err);
}

function stepWork(state: GameState, p: PrologueState, c: ContractState, op: OperatorState, dt: number): void {
  if (!op.target) claimWork(p, op, c);
  if (!op.target) return;
  op.progress += dt;
  for (let guard = 0; guard < 4 && op.target && op.progress >= op.need; guard++) {
    const carry = op.progress - op.need;
    const target = op.target;
    finishWork(state, p, c, target, errorChance(op, target.stage, c.id));
    op.target = null;
    op.progress = 0;
    claimWork(p, op, c);
    if (op.target) op.progress = carry;
  }
}

function stepMachine(state: GameState, p: PrologueState, c: ContractState, dt: number): void {
  const m = p.tabulator;
  if (!m.owned) return;
  const stage = T.tabulator.automatedStage;
  const k = p.stages.indexOf(stage);
  const claim = (): void => {
    const row = findReadyCell(c, p.stages, k);
    if (row < 0) return;
    setCell(c, row, k, (getCell(c, row, k) & ~STATUS_MASK) | WORKING);
    m.target = { row, stage };
    m.progress = 0;
    m.need = machineSeconds(c.id);
  };
  if (!m.target) claim();
  if (!m.target) return;
  m.progress += dt;
  for (let guard = 0; guard < 4 && m.target && m.progress >= m.need; guard++) {
    const carry = m.progress - m.need;
    finishWork(state, p, c, m.target, machineErrorChance(c.id));
    m.target = null;
    m.progress = 0;
    claim();
    if (m.target) m.progress = carry;
  }
}

// --- checking ------------------------------------------------------------------------------------------------------

/** A check found a wrong value: find the cells that were computed wrongly and send them and everything built on them back. */
function handleCatch(p: PrologueState, ctx: SimContext, c: ContractState, row: number, k: number): void {
  const roots = collectRoots(c, p.stages, row, k);
  const redo = forwardClosure(c, p.stages, roots);
  let cleared = 0;
  for (const [r, s] of redo) {
    if (status(getCell(c, r, s)) === PENDING) continue;
    const stage = p.stages[s] as StageId;
    for (const op of p.roster) if (sameTarget(op.target, r, stage)) {
      op.target = null;
      op.progress = 0;
      op.need = 0;
    }
    if (sameTarget(p.tabulator.target, r, stage)) {
      p.tabulator.target = null;
      p.tabulator.progress = 0;
      p.tabulator.need = 0;
    }
    setCell(c, r, s, REDO);
    cleared += 1;
  }
  p.stats.errorsCaught += 1;
  p.stats.cellsRedone += cleared;
  ctx.emit('prologue/error-caught', {
    row,
    stage: p.stages[k],
    rootRows: [...new Set(roots.map(([r]) => r))],
    cleared,
  });
}

function finishCheck(state: GameState, p: PrologueState, ctx: SimContext, c: ContractState, op: OperatorState, target: Target): void {
  const k = p.stages.indexOf(target.stage);
  const v = getCell(c, target.row, k);
  if (k < 0 || status(v) !== DONE || (v & CHECK_CLAIM) === 0) return;
  setCell(c, target.row, k, v & ~CHECK_CLAIM);
  p.windows.checks.push(p.elapsed);
  if ((v & BAD) !== 0 && nextFloat(state) < catchChance(op)) {
    p.windows.caught.push(p.elapsed);
    handleCatch(p, ctx, c, target.row, k);
    return;
  }
  setCell(c, target.row, k, (v & ~CHECK_CLAIM) | CHECKED);
  if (k === p.stages.length - 1) {
    p.windows.rows.push(p.elapsed);
    p.stats.rowsValidated += 1;
  }
}

function claimCheck(p: PrologueState, op: OperatorState, c: ContractState): void {
  const post = op.post;
  if (!post || post.kind !== 'check') return;
  const k = p.stages.indexOf(post.stage);
  if (k < 0) return;
  const row = findUncheckedCell(c, k);
  if (row < 0) return;
  setCell(c, row, k, getCell(c, row, k) | CHECK_CLAIM);
  op.target = { row, stage: post.stage };
  op.progress = 0;
  op.need = checkSeconds(op);
}

function stepCheck(state: GameState, p: PrologueState, ctx: SimContext, c: ContractState, op: OperatorState, dt: number): void {
  if (!op.target) claimCheck(p, op, c);
  if (!op.target) return;
  op.progress += dt;
  for (let guard = 0; guard < 4 && op.target && op.progress >= op.need; guard++) {
    const carry = op.progress - op.need;
    const target = op.target;
    op.target = null;
    op.progress = 0;
    finishCheck(state, p, ctx, c, op, target);
    claimCheck(p, op, c);
    if (op.target) op.progress = carry;
  }
}

// --- delivery, bottleneck, ending ---------------------------------------------------------------------------------

function deliver(state: GameState, p: PrologueState, ctx: SimContext, c: ContractState): void {
  const def = getContractDef(c.id);
  const last = p.stages.length - 1;
  const badRows = rowsBad(c, last);
  const lateSeconds = Math.max(0, p.elapsed - c.deadlineAt);
  const D = T.delivery;
  const quality = Math.max(D.minQuality, 1 - (badRows / c.rows) * D.badRowPenalty);
  const lateFactor = Math.max(D.minLateFactor, 1 - (D.latePenaltyPerMinute * lateSeconds) / 60);
  const payout = Math.round((def?.payout ?? 0) * quality * lateFactor);
  state.resources.cash += payout;
  if (badRows === 0) state.resources.reputation += D.cleanReputation;
  p.stats.earned += payout;
  p.deliveredTier = Math.max(p.deliveredTier, c.tier);
  p.deliveries.push({ contractId: c.id, tier: c.tier, at: p.elapsed, payout, badRows, lateSeconds });
  p.contract = null;
  for (const op of p.roster) {
    op.target = null;
    op.progress = 0;
    op.need = 0;
  }
  p.tabulator.target = null;
  p.tabulator.progress = 0;
  p.offers = c.tier >= T.finalTier ? [] : contractsOfTier(c.tier + 1).map((d) => d.id);
  ctx.emit('prologue/contract-delivered', { contractId: c.id, payout, badRows, lateSeconds, rows: c.rows });
  if (c.tier >= T.finalTier) arrive(p, ctx, 'delivered');
}

function arrive(p: PrologueState, ctx: SimContext, reason: 'final-contract' | 'timeout' | 'delivered'): void {
  if (p.phase !== 'room') return;
  p.phase = 'machine';
  p.result = {
    outcome: 'machine',
    operatorTeam: true,
    operators: p.roster.length,
    calculators: p.calculators,
    tabulator: p.tabulator.owned,
    cashBonus: 0,
  };
  const c = p.contract;
  refreshMetrics(p);
  ctx.emit('prologue/machine-arrived', {
    reason,
    elapsed: p.elapsed,
    contractId: c?.id ?? null,
    rowsVerified: c ? rowsVerified(c, p.stages.length - 1) : 0,
    rows: c?.rows ?? 0,
    operators: p.roster.length,
    calculators: p.calculators,
    tabulator: p.tabulator.owned,
  });
}

function trackBottleneck(p: PrologueState, ctx: SimContext): void {
  const b = p.metrics.bottleneck;
  const tier = p.contract?.tier ?? 0;
  const B = T.bottleneck;
  const age = p.contract ? p.elapsed - p.contract.acceptedAt : 0;
  if (b === null || tier < B.minTier || age < B.minContractSeconds) {
    if (p.bottleneckCandidate !== null) {
      p.bottleneckCandidate = null;
      p.bottleneckSince = p.elapsed;
    } else if (p.elapsed - p.bottleneckSince >= B.holdSeconds) {
      p.bottleneckReported = null;
    }
    return;
  }
  if (p.bottleneckCandidate === null) p.bottleneckSince = p.elapsed;
  // A bottleneck that moves between stages is still the same trouble: the hold timer only restarts when it goes away.
  p.bottleneckCandidate = b;
  if (p.elapsed - p.bottleneckSince >= B.holdSeconds && p.bottleneckReported !== b) {
    p.bottleneckReported = b;
    if (p.firstBottleneckAt === null) p.firstBottleneckAt = p.elapsed;
    const m = p.metrics.stages.find((s) => s.stage === b);
    ctx.emit('prologue/bottleneck', { stage: b, queue: m?.queue ?? 0, capacity: m?.capacity ?? 0 });
  }
}

function trimWindows(p: PrologueState): void {
  const cutoff = p.elapsed - T.windowSeconds;
  for (const list of [p.windows.rows, p.windows.checks, p.windows.caught]) {
    let n = 0;
    while (n < list.length && (list[n] as number) < cutoff) n += 1;
    if (n > 0) list.splice(0, n);
  }
}

// --- step ----------------------------------------------------------------------------------------------------------

function step(state: GameState, ctx: SimContext, dt: number): void {
  const p = ensurePrologue(state, ctx);
  if (p.phase !== 'room' || p.roomPaused) return;
  p.elapsed += dt;

  const due = p.roster.reduce((sum, op) => sum + (getOperatorCard(op.id)?.wage ?? 0), 0) * (dt / 60);
  const spent = Math.min(due, Math.max(0, state.resources.cash));
  if (state.resources.cash >= due) {
    state.resources.cash -= due;
    p.stats.wagesPaid += due;
    p.unpaid = false;
  } else {
    p.stats.wagesPaid += state.resources.cash;
    state.resources.cash = 0;
    p.unpaid = due > 0;
  }
  ctx.recordCashFlow?.({ spent });

  const c = p.contract;
  if (c) {
    for (const op of p.roster) {
      if (!op.post) continue;
      if (op.post.kind === 'work') stepWork(state, p, c, op, dt);
      else stepCheck(state, p, ctx, c, op, dt);
    }
    stepMachine(state, p, c, dt);
    if (rowsVerified(c, p.stages.length - 1) === c.rows) deliver(state, p, ctx, c);
  }

  if (p.phase === 'room') {
    if (p.machineArrivesAt !== null && p.elapsed >= p.machineArrivesAt) arrive(p, ctx, 'final-contract');
    else if (p.elapsed >= T.machine.autoArrivalSeconds) arrive(p, ctx, 'timeout');
  }

  trimWindows(p);
  if (p.phase === 'room' && p.elapsed - p.metricsAt >= T.metricsIntervalSeconds) {
    refreshMetrics(p);
    trackBottleneck(p, ctx);
  }
}

// --- commands ------------------------------------------------------------------------------------------------------

type Handler<C extends PrologueCommand> = (state: GameState, cmd: C, ctx: SimContext) => CommandResult;

/** Runs `fn` on the prologue state while the room phase is active, then refreshes the cached metrics. */
function inRoom<C extends PrologueCommand>(fn: (p: PrologueState, state: GameState, cmd: C, ctx: SimContext) => CommandResult): Handler<C> {
  return (state, cmd, ctx) => {
    const p = ensurePrologue(state, ctx);
    if (p.phase !== 'room') return fail('prologue.error.notActive');
    const result = fn(p, state, cmd, ctx);
    if (result.ok && p.phase === 'room') refreshMetrics(p);
    return result;
  };
}

const findOperator = (p: PrologueState, id: unknown): OperatorState | undefined =>
  typeof id === 'string' ? p.roster.find((op) => op.id === id) : undefined;

function validPost(p: PrologueState, post: unknown): Post | string {
  if (typeof post !== 'object' || post === null) return 'prologue.error.badPost';
  const { kind, stage } = post as { kind?: unknown; stage?: unknown };
  if (kind === 'work') {
    if (stage === 'any') return { kind: 'work', stage: 'any' };
    if (typeof stage !== 'string' || !p.stages.includes(stage as StageId)) return 'prologue.error.badStage';
    if (p.tabulator.owned && stage === T.tabulator.automatedStage) return 'prologue.error.stageAutomated';
    return { kind: 'work', stage: stage as StageId };
  }
  if (kind === 'check') {
    if (typeof stage !== 'string' || !p.stages.includes(stage as StageId)) return 'prologue.error.badStage';
    return { kind: 'check', stage: stage as StageId };
  }
  return 'prologue.error.badPost';
}

const assign = inRoom<Extract<PrologueCommand, { type: 'prologue/assign' }>>((p, _state, cmd) => {
  const op = findOperator(p, cmd.operatorId);
  if (!op) return fail('prologue.error.unknownOperator');
  let post: Post | null = null;
  if (cmd.post !== null) {
    const checked = validPost(p, cmd.post);
    if (typeof checked === 'string') return fail(checked);
    post = checked;
  }
  const same = JSON.stringify(op.post) === JSON.stringify(post);
  if (same) return OK;
  releaseTarget(p, op);
  op.post = post;
  return OK;
});

const hire = inRoom<Extract<PrologueCommand, { type: 'prologue/hire' }>>((p, state, cmd, ctx) => {
  const card = typeof cmd.operatorId === 'string' ? getOperatorCard(cmd.operatorId) : undefined;
  if (!card) return fail('prologue.error.unknownOperator');
  if (findOperator(p, cmd.operatorId)) return fail('prologue.error.alreadyHired');
  if (p.roster.length >= T.maxOperators) return fail('prologue.error.roomFull');
  if (state.resources.cash < T.hireFee) return fail('prologue.error.notEnoughCash');
  state.resources.cash -= T.hireFee;
  ctx.recordCashFlow?.({ spent: T.hireFee });
  p.roster.push(newOperator(cmd.operatorId));
  ctx.emit('prologue/hired', { operatorId: cmd.operatorId });
  return OK;
});

const fire = inRoom<Extract<PrologueCommand, { type: 'prologue/fire' }>>((p, _state, cmd, ctx) => {
  const op = findOperator(p, cmd.operatorId);
  if (!op) return fail('prologue.error.unknownOperator');
  releaseTarget(p, op);
  p.roster.splice(p.roster.indexOf(op), 1);
  ctx.emit('prologue/fired', { operatorId: op.id });
  return OK;
});

const equip = inRoom<Extract<PrologueCommand, { type: 'prologue/equip' }>>((p, _state, cmd) => {
  const op = findOperator(p, cmd.operatorId);
  if (!op) return fail('prologue.error.unknownOperator');
  if (typeof cmd.equipped !== 'boolean') return fail('prologue.error.badArgument');
  if (cmd.equipped && !op.calculator) {
    if (p.roster.filter((o) => o.calculator).length >= p.calculators) return fail('prologue.error.noFreeCalculator');
    op.calculator = true;
  } else if (!cmd.equipped) {
    op.calculator = false;
  }
  return OK;
});

function installTabulator(p: PrologueState): void {
  // Nobody can be hand-accumulating any more: whoever was on that stage becomes idle.
  const stage = T.tabulator.automatedStage;
  for (const op of p.roster) {
    if (op.post?.kind === 'work' && op.post.stage === stage) {
      releaseTarget(p, op);
      op.post = null;
    } else if (op.post?.kind === 'work' && op.target?.stage === stage) {
      releaseTarget(p, op);
    }
  }
  const at = p.stages.indexOf(stage);
  const c = p.contract;
  if (c) insertStageColumn(c, at, (row) => status(getCell(c, row, at)) === DONE);
  p.stages.splice(at, 0, T.tabulator.punchStage);
  p.tabulator.owned = true;
}

const buy = inRoom<Extract<PrologueCommand, { type: 'prologue/buy' }>>((p, state, cmd, ctx) => {
  if (cmd.item !== 'calculator' && cmd.item !== 'tabulator') return fail('prologue.error.badArgument');
  if (!isUnlocked(p, cmd.item)) return fail('prologue.error.locked');
  const price = itemPrice(p, cmd.item);
  if (price === null) return fail('prologue.error.soldOut');
  let owner: OperatorState | undefined;
  if (cmd.item === 'calculator') {
    if (cmd.operatorId !== undefined) {
      owner = findOperator(p, cmd.operatorId);
      if (!owner) return fail('prologue.error.unknownOperator');
    }
  }
  if (state.resources.cash < price) return fail('prologue.error.notEnoughCash');
  state.resources.cash -= price;
  ctx.recordCashFlow?.({ spent: price });
  if (cmd.item === 'tabulator') {
    installTabulator(p);
  } else {
    p.calculators += 1;
    // Without a named owner it goes to someone already multiplying, if there is a free hand.
    owner ??= p.roster.find((o) => !o.calculator && o.post?.kind === 'work' && o.post.stage === T.calculator.stage);
    if (owner) owner.calculator = true;
  }
  ctx.emit('prologue/bought', { item: cmd.item, price });
  return OK;
});

const acceptContract = inRoom<Extract<PrologueCommand, { type: 'prologue/acceptContract' }>>((p, _state, cmd, ctx) => {
  if (p.contract) return fail('prologue.error.contractActive');
  if (typeof cmd.contractId !== 'string' || !p.offers.includes(cmd.contractId)) return fail('prologue.error.notOffered');
  const def = getContractDef(cmd.contractId);
  if (!def) return fail('prologue.error.notOffered');
  p.contract = createContract(def, p.elapsed, p.stages.length);
  p.offers = [];
  p.bottleneckCandidate = null;
  p.bottleneckSince = p.elapsed;
  p.bottleneckReported = null;
  ctx.emit('prologue/contract-accepted', { contractId: def.id, category: def.category, rows: def.rows });
  if (def.tier >= T.finalTier) {
    p.machineArrivesAt = p.elapsed + T.machine.arrivalDelaySeconds;
    ctx.emit('prologue/machine-announced', { arrivesAt: p.machineArrivesAt });
  }
  return OK;
});

const setPaused = inRoom<Extract<PrologueCommand, { type: 'prologue/setPaused' }>>((p, _state, cmd) => {
  if (typeof cmd.paused !== 'boolean') return fail('prologue.error.badArgument');
  p.roomPaused = cmd.paused;
  return OK;
});

const skip = inRoom<Extract<PrologueCommand, { type: 'prologue/skip' }>>((p, state, _cmd, ctx) => {
  const S = T.skip;
  for (const op of p.roster) {
    releaseTarget(p, op);
    op.post = null;
  }
  releaseMachine(p);
  const cashBonus = ctx.canPostCashFlow?.({ extraGrants: S.bonusCash }) === false ? 0 : S.bonusCash;
  state.resources.cash += cashBonus;
  ctx.recordCashFlow?.({ extraGrants: cashBonus });
  p.calculators = Math.max(p.calculators, S.calculators);
  if (S.tabulator && !p.tabulator.owned) installTabulator(p);
  p.contract = null;
  p.offers = [];
  p.machineArrivesAt = null;
  p.phase = 'skipped';
  p.result = {
    outcome: 'skipped',
    operatorTeam: S.operatorTeam,
    operators: p.roster.length,
    calculators: p.calculators,
    tabulator: p.tabulator.owned,
    cashBonus,
  };
  refreshMetrics(p);
  ctx.emit('prologue/skipped', { ...p.result });
  return OK;
});

export const prologueCommands: Record<string, CommandHandler> = {
  'prologue/assign': assign,
  'prologue/hire': hire,
  'prologue/fire': fire,
  'prologue/buy': buy,
  'prologue/equip': equip,
  'prologue/acceptContract': acceptContract,
  'prologue/setPaused': setPaused,
  'prologue/skip': skip,
};

export const prologueSystem: SimSystem = {
  id: PROLOGUE_ID,
  offCalendar: (state) => (getPrologue(state)?.phase ?? 'room') === 'room',
  validateSave(state) {
    const p = getPrologue(state);
    if (!p) return;
    const contracts = { has: (id: string) => getContractDef(id) !== undefined };
    const operators = { has: (id: string) => getOperatorCard(id) !== undefined };
    knownIds([...p.offers, ...(p.contract ? [p.contract.id] : [])], contracts, 'prologue.contracts');
    knownIds(p.roster.map((op) => op.id), operators, 'prologue.roster');
  },
  step,
  commands: prologueCommands,
};
