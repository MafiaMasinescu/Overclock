import type { Engine } from '../../engine';
import { getPrologue, isUnlocked, itemPrice } from './system';
import { PROLOGUE_TUNING, getOperatorCard } from './tuning';
import type { PrologueState } from './types';

/** Test helper: issues the commands a sensible, not especially clever player would. Pure logic over the public commands. */
export interface ScriptedPlayerOptions {
  /** Room seconds between decisions (reaction time). */
  reactionSeconds?: number;
  /** Which of the offered contracts to accept: index into the offer list. */
  offerIndex?: number;
  buyCalculator?: boolean;
  buyTabulator?: boolean;
  hire?: boolean;
}

const HIRE_ORDER = ['frances', 'harold', 'lena', 'june'];

export function createScriptedPlayer(engine: Engine, options: ScriptedPlayerOptions = {}): { act(): void } {
  const reaction = options.reactionSeconds ?? 4;
  const opts = { offerIndex: 0, buyCalculator: true, buyTabulator: true, hire: true, ...options };
  let nextAt = 0;
  const cmd = (type: string, payload: Record<string, unknown> = {}): boolean => engine.dispatch({ type, ...payload }).ok;

  return {
    act() {
      const state = engine.getState();
      const p = getPrologue(state);
      if (!p || p.phase !== 'room' || p.elapsed < nextAt) return;
      nextAt = p.elapsed + reaction;

      // 1. Take the next contract.
      if (!p.contract && p.offers.length > 0) {
        const id = p.offers[Math.min(opts.offerIndex, p.offers.length - 1)] as string;
        cmd('prologue/acceptContract', { contractId: id });
      }

      // 2. Spend money.
      const cash = (): number => engine.getState().resources.cash;
      if (opts.buyTabulator && isUnlocked(p, 'tabulator') && !p.tabulator.owned && p.calculators > 0) {
        const price = itemPrice(p, 'tabulator');
        if (price !== null && cash() >= price) cmd('prologue/buy', { item: 'tabulator' });
      }
      if (opts.buyCalculator && isUnlocked(p, 'calculator') && p.calculators < 1) {
        const price = itemPrice(p, 'calculator');
        if (price !== null && cash() >= price) {
          const fastest = [...p.roster]
            .filter((o) => o.post?.kind !== 'check')
            .sort((a, b) => (getOperatorCard(b.id)?.speed ?? 0) - (getOperatorCard(a.id)?.speed ?? 0))[0];
          if (fastest && cmd('prologue/buy', { item: 'calculator', operatorId: fastest.id })) {
            cmd('prologue/assign', { operatorId: fastest.id, post: { kind: 'work', stage: 'multiply' } });
          }
        }
      }
      if (opts.hire && p.contract) {
        const wanted = Math.min(PROLOGUE_TUNING.maxOperators, 3 + p.contract.tier - 1 + (p.tabulator.owned ? 1 : 0));
        if (p.roster.length < wanted && cash() >= PROLOGUE_TUNING.hireFee + 80) {
          const next = HIRE_ORDER.find((id) => !p.roster.some((o) => o.id === id));
          if (next) cmd('prologue/hire', { operatorId: next });
        }
      }

      // 3. Staff the room: the most careful people check, everybody else floats.
      staff(p, cmd);
    },
  };
}

function staff(p: PrologueState, cmd: (type: string, payload?: Record<string, unknown>) => boolean): void {
  const last = p.stages[p.stages.length - 1];
  if (!last) return;
  const care = (id: string): number => getOperatorCard(id)?.catchChance ?? 0;
  const verify = p.metrics.stages.find((s) => s.stage === 'verify');
  const checkers = p.roster.filter((o) => o.post?.kind === 'check');
  const floaters = p.roster.filter((o) => o.post?.kind === 'work' && o.post.stage === 'any');

  // Newcomers: the first careful person checks, everybody else floats.
  for (const op of p.roster) {
    if (op.post !== null) continue;
    const needsChecker = checkers.length === 0 && op.id === [...p.roster].sort((a, b) => care(b.id) - care(a.id))[0]?.id;
    cmd('prologue/assign', { operatorId: op.id, post: needsChecker ? { kind: 'check', stage: last } : { kind: 'work', stage: 'any' } });
  }

  // Rebalance: more checkers when finished rows pile up, fewer when they wait for nothing.
  // A reasonable player reacts to the bottleneck the room has reported (the event in the log), not to raw queue lengths.
  const queue = verify?.queue ?? 0;
  const maxCheckers = Math.max(1, Math.ceil(p.roster.length / 3));
  if (p.bottleneckReported === 'verify' && checkers.length < maxCheckers) {
    const next = [...floaters].sort((a, b) => care(b.id) - care(a.id))[0];
    if (next) cmd('prologue/assign', { operatorId: next.id, post: { kind: 'check', stage: last } });
  } else if (queue === 0 && checkers.length > 1) {
    const idle = [...checkers].sort((a, b) => care(a.id) - care(b.id))[0];
    if (idle && !idle.target) cmd('prologue/assign', { operatorId: idle.id, post: { kind: 'work', stage: 'any' } });
  }
}

/** Runs the engine one tick at a time (so the player reacts continuously) until `done` or the limit is reached. */
export function runUntil(
  engine: Engine,
  player: { act(): void } | null,
  done: () => boolean,
  maxSeconds: number,
): void {
  const ticks = Math.round(maxSeconds * 10);
  for (let i = 0; i < ticks && !done(); i++) {
    player?.act();
    engine.advance(100);
  }
}

export function eventTimes(engine: Engine, kind: string): number[] {
  return engine.getState().eventLog.filter((e) => e.kind === kind).map((e) => e.tick / 10);
}
