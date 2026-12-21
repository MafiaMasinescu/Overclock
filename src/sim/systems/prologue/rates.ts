import { getContractDef, getOperatorCard, PROLOGUE_TUNING, stageWeight } from './tuning';
import type { OperatorState, PrologueState, StageId, WorkStage } from './types';

const T = PROLOGUE_TUNING;

/** Seconds an operator needs for one cell of `stage` (they must be on a work post). */
export function workSeconds(p: PrologueState, op: OperatorState, stage: StageId, contractId: string): number {
  const card = getOperatorCard(op.id);
  if (!card) return Infinity;
  let mult = card.specialty[stage] ?? 1;
  if (op.calculator && stage === T.calculator.stage) mult *= T.calculator.speedMultiplier;
  if (op.post?.kind === 'work' && op.post.stage === 'any') mult *= T.floater.speedFactor;
  if (p.unpaid) mult *= T.unpaidSpeedFactor;
  return (60 * stageWeight(contractId, stage)) / (card.speed * mult);
}

/** Chance that a cell of `stage` finished by this operator is wrong. */
export function errorChance(op: OperatorState, stage: StageId, contractId: string): number {
  const card = getOperatorCard(op.id);
  if (!card) return 0;
  let rate = card.errorRate * T.stages[stage].errorMult;
  if (op.calculator && stage === T.calculator.stage) rate *= T.calculator.errorMultiplier;
  if (op.post?.kind === 'work' && op.post.stage === 'any') rate *= T.floater.errorFactor;
  return Math.min(T.maxErrorRate, rate * (getContractDef(contractId)?.errorScale ?? 1));
}

export function machineSeconds(contractId: string): number {
  const stage = T.tabulator.automatedStage;
  return (60 * stageWeight(contractId, stage)) / T.tabulator.speed; // the machine does not strike
}

export function machineErrorChance(contractId: string): number {
  return T.tabulator.errorRate * (getContractDef(contractId)?.errorScale ?? 1);
}

export function checkSeconds(op: OperatorState): number {
  const card = getOperatorCard(op.id);
  if (!card) return Infinity;
  return 60 / card.checkSpeed; // checking is clerical: a pay strike only slows the calculation
}

export function catchChance(op: OperatorState): number {
  return getOperatorCard(op.id)?.catchChance ?? 0;
}

/** Stage a floater is working on / will pick: used by the allocator when it is not tied to a stage. */
export function isFloater(op: OperatorState): op is OperatorState & { post: { kind: 'work'; stage: WorkStage } } {
  return op.post?.kind === 'work' && op.post.stage === 'any';
}
