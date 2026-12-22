import type { Command, CommandResult } from '../../commands';
import type { GameState } from '../../state';
import type { CashFlow, SimContext } from '../../systems';
import { readMeta, type ChallengeFailure, type ChallengeId, type MetaRun } from './profile';
import { META_TUNING as tuning } from './tuning';

export const META_ERRORS = {
  locked: 'meta.error.locked',
  confirmed: 'meta.error.confirmed',
  unknownUpgrade: 'meta.error.unknown-upgrade',
  maxUpgrade: 'meta.error.max-upgrade',
  prerequisites: 'meta.error.prerequisites',
  insufficientInsights: 'meta.error.insufficient-insights',
  challengeDev: 'meta.error.challenge-dev',
  challengeRestart: 'meta.error.challenge-restart',
  challengePower: 'meta.error.challenge-power',
  challengeGrants: 'meta.error.challenge-grants',
  challengeSpend: 'meta.error.challenge-spend',
  challengeLoan: 'meta.error.challenge-loan',
  challengeOverclock: 'meta.error.challenge-overclock',
} as const;

export type { CashFlow } from '../../systems';

export interface CommandImpact extends CashFlow {
  /** Maximum whole-facility draw for the proposed change, including accelerators and cooling. */
  readonly powerW?: number;
}

export const powerCommands: ReadonlySet<string> = new Set([
  'hw/place', 'hw/remove', 'hw/rotate', 'hw/setProfile', 'hw/setManual',
  'net/connect', 'net/remove', 'net/autoRoute', 'net/autoRouteAll', 'net/setAutoRouting',
  'task/accept', 'task/resume', 'task/setWeight', 'research/start', 'research/respec', 'campaign/advance',
  'quantum/place', 'quantum/remove', 'quantum/chooseTechnology', 'quantum/setCodeDistance', 'quantum/run',
  'ch2/setIsaEmulation', 'ch2/setPacketRouting', 'ch2/setVirtualMemory',
  'ch3/replicateRack', 'ch3/expandFacility',
]);

const OK = { ok: true } as const;
export const reject = (error: string): CommandResult => ({ ok: false, error });
export const nonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

function budgetViolation(stats: MetaRun['stats'], flow: CashFlow): ChallengeFailure | undefined {
  const { extraGrants = 0, spent = 0 } = flow;
  if (!nonnegative(extraGrants) || stats.extraGrants + extraGrants > tuning.fixedBudgetGrantCap) return 'grant-cap';
  if (!nonnegative(spent) || stats.spent + spent > tuning.fixedBudgetSpendCap) return 'spend-cap';
}

export function guardChallengeCommand(state: GameState, cmd: Command, powerCapW: number, impact: CommandImpact = {}): CommandResult {
  const run = readMeta(state)?.run;
  const challenge = run?.challenge;
  if (challenge && challenge.status !== 'failed' && cmd.type === 'econ/restartChapter') {
    return reject(META_ERRORS.challengeRestart);
  }
  if (!run || challenge?.status !== 'active') return OK;
  if (cmd.type.startsWith('dev/') && !(cmd.type === 'dev/enable' && challenge.id === 'speedrun-generation')) {
    return reject(META_ERRORS.challengeDev);
  }
  if (challenge.id === 'fixed-budget') {
    if (cmd.type === 'econ/takeLoan') return reject(META_ERRORS.challengeLoan);
    const reason = budgetViolation(run.stats, impact);
    if (reason) return reject(reason === 'grant-cap' ? META_ERRORS.challengeGrants : META_ERRORS.challengeSpend);
  }
  if (challenge.id === 'low-power' && (impact.powerW !== undefined || powerCommands.has(cmd.type)) &&
      (!nonnegative(impact.powerW) || impact.powerW > powerCapW)) return reject(META_ERRORS.challengePower);
  if (challenge.id === 'no-overclock' && (cmd.type === 'hw/setManual' ||
      (cmd.type === 'hw/setProfile' && 'profile' in cmd && (cmd.profile === 'boost' || cmd.profile === 'manual')))) {
    return reject(META_ERRORS.challengeOverclock);
  }
  return OK;
}

export function failChallenge(state: GameState, ctx: SimContext, failure: ChallengeFailure): void {
  const run = readMeta(state)?.run;
  if (run?.resetConfirmed || run?.challenge?.status !== 'active') return;
  Object.assign(run.challenge, { status: 'failed', failure });
  ctx.emit('challenge/failed', { id: run.challenge.id, failure });
}

/** Call before an autonomous extra grant or expense is posted. */
export function canPostCashFlow(state: GameState, flow: CashFlow): boolean {
  const run = readMeta(state)?.run;
  return run?.challenge?.id !== 'fixed-budget' || run.challenge.status !== 'active' || !budgetViolation(run.stats, flow);
}

/** Call once per applied cash flow, including automatic bills. */
export function recordCashFlow(state: GameState, ctx: SimContext, flow: CashFlow): void {
  const run = readMeta(state)?.run;
  if (run?.challenge?.id !== 'fixed-budget' || run.challenge.status !== 'active' || run.resetConfirmed) return;
  const reason = budgetViolation(run.stats, flow);
  if (reason) failChallenge(state, ctx, reason);
  if (nonnegative(flow.extraGrants) && Number.isFinite(run.stats.extraGrants + flow.extraGrants)) {
    run.stats.extraGrants += flow.extraGrants;
  }
  if (nonnegative(flow.spent) && Number.isFinite(run.stats.spent + flow.spent)) run.stats.spent += flow.spent;
}

/** Feed before advancing simulation ticks, including calls too short to produce a tick. */
export function recordActiveTime(state: GameState, realMs: number): void {
  const run = readMeta(state)?.run;
  if (state.paused || run?.resetConfirmed || run?.challenge?.id !== 'speedrun-generation' ||
      run.challenge.status !== 'active' || !nonnegative(realMs)) return;
  run.stats.elapsedActiveMs = Math.min(Number.MAX_SAFE_INTEGER, run.stats.elapsedActiveMs + realMs);
}

export function betterResult(id: ChallengeId, score: number, previous?: number): boolean {
  if (previous === undefined) return true;
  return id === 'low-power' || id === 'speedrun-generation' ? score < previous : score > previous;
}
