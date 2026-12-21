import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createGame, loadGame } from '../../engine';
import type { Engine } from '../../engine';
import { testContent } from '../../testkit';
import { BAD, CHECKED, DONE, ERR, PENDING, cellKind, collectRoots, forwardClosure, getCell, status } from './cells';
import { computeMetrics } from './metrics';
import { PROLOGUE_KEYS_RO, contractKey, itemKey, operatorKey, stageKey } from './keys';
import { createScriptedPlayer, eventTimes, runUntil } from './scriptedPlayer.testkit';
import { getPrologue, isUnlocked, prologueSystem } from './system';
import { PROLOGUE_TUNING } from './tuning';
import type { ContractState, OperatorState, PrologueState, StageId } from './types';

const T = PROLOGUE_TUNING;

function fresh(seed = 1): Engine {
  const engine = createGame(seed, testContent, [prologueSystem]);
  engine.advance(100); // the first tick creates the prologue state
  return engine;
}

const P = (engine: Engine): PrologueState => getPrologue(engine.getState()) as PrologueState;
const cash = (engine: Engine): number => engine.getState().resources.cash;
const send = (engine: Engine, type: string, payload: Record<string, unknown> = {}) => engine.dispatch({ type, ...payload });

function run(engine: Engine, seconds: number, player?: { act(): void }): void {
  for (let i = 0; i < Math.round(seconds * 10); i++) {
    player?.act();
    engine.advance(100);
  }
}

function operator(id: string, post: OperatorState['post'] = null): OperatorState {
  return { id, post, calculator: false, target: null, progress: 0, need: 0 };
}

/** Replaces the active contract by an empty one of `rows` rows. */
function setContract(engine: Engine, id: string, rows: number, tier = 3): ContractState {
  const p = P(engine);
  const c: ContractState = {
    id,
    tier,
    rows,
    acceptedAt: p.elapsed,
    deadlineAt: p.elapsed + 1000,
    cells: Array.from({ length: rows }, () => new Array<number>(p.stages.length).fill(PENDING)),
  };
  p.contract = c;
  return c;
}

/** Marks the given stages finished (and correct) for every row. */
function finish(engine: Engine, stages: StageId[]): void {
  const p = P(engine);
  for (const row of (p.contract as ContractState).cells) {
    for (const stage of stages) row[p.stages.indexOf(stage)] = DONE;
  }
}

const cell = (engine: Engine, row: number, stage: StageId): number => {
  const p = P(engine);
  return getCell(p.contract as ContractState, row, p.stages.indexOf(stage));
};
const setCell = (engine: Engine, row: number, stage: StageId, value: number): void => {
  const p = P(engine);
  ((p.contract as ContractState).cells[row] as number[])[p.stages.indexOf(stage)] = value;
};

/** Every finished cell must have all its dependencies finished; only finished cells can be checked or bad. */
function assertInvariants(p: PrologueState): void {
  const c = p.contract;
  if (!c) return;
  for (let row = 0; row < c.rows; row++) {
    for (let k = 0; k < p.stages.length; k++) {
      const v = getCell(c, row, k);
      if (status(v) !== DONE) {
        expect(v & (CHECKED | BAD | ERR)).toBe(0);
        continue;
      }
      if (k > 0) expect(status(getCell(c, row, k - 1))).toBe(DONE);
      if (p.stages[k] === 'accumulate' && row > 0) expect(status(getCell(c, row - 1, k))).toBe(DONE);
    }
  }
}

describe('prologue: setup', () => {
  it('starts with the first small table, three operators and the starting cash', () => {
    const engine = fresh();
    const p = P(engine);
    expect(p.phase).toBe('room');
    expect(p.roster.map((o) => o.id)).toEqual([...T.startingOperators]);
    expect(p.contract?.id).toBe(T.firstContract);
    expect(p.stages).toEqual(['lookup', 'multiply', 'accumulate', 'transcribe']);
    expect(p.contract?.cells).toHaveLength(5);
    expect(cash(engine)).toBeCloseTo(T.startingCash, 0);
    expect(engine.getState().eventLog.some((e) => e.kind === 'prologue/started')).toBe(true);
  });

  it('keeps its state plain JSON: save and load continue identically', () => {
    const engine = fresh(5);
    run(engine, 30, createScriptedPlayer(engine));
    const copy = loadGame(engine.snapshot(), testContent, [prologueSystem]);
    expect(copy.snapshot()).toBe(engine.snapshot());
    // Players are stateless apart from their reaction clock, which lives in the room time.
    run(engine, 60, createScriptedPlayer(engine));
    run(copy, 60, createScriptedPlayer(copy));
    expect(copy.snapshot()).toBe(engine.snapshot());
  });

  it('is deterministic: same seed and commands give the same game, other seeds diverge', () => {
    const play = (seed: number): string => {
      const engine = createGame(seed, testContent, [prologueSystem]);
      runUntil(engine, createScriptedPlayer(engine), () => false, 150);
      return engine.snapshot();
    };
    expect(play(3)).toBe(play(3));
    expect(new Set([1, 2, 3, 4, 5, 6].map(play)).size).toBeGreaterThan(1);
  });
});

describe('prologue: cell dependencies', () => {
  it('does nothing on a stage whose input is not finished, and never breaks the dependency order', () => {
    const engine = fresh();
    const p = P(engine);
    send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'multiply' } });
    run(engine, 20);
    expect(p.stats.cellsDone).toBe(0); // nothing to multiply yet: nobody did the lookups
    send(engine, 'prologue/assign', { operatorId: 'walt', post: { kind: 'work', stage: 'lookup' } });
    for (let i = 0; i < 400; i++) {
      engine.advance(100);
      assertInvariants(p);
    }
    expect(p.stats.cellsDone).toBeGreaterThan(5);
    expect(cell(engine, 0, 'accumulate')).toBe(PENDING); // lookup and multiply done, but nobody accumulates
  });

  it('accumulates strictly row by row (difference method)', () => {
    const engine = fresh();
    setContract(engine, 'ballistic-3', 12);
    finish(engine, ['lookup', 'multiply']);
    send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'accumulate' } });
    send(engine, 'prologue/assign', { operatorId: 'walt', post: { kind: 'work', stage: 'accumulate' } });
    let doneCount = 0;
    for (let i = 0; i < 300; i++) {
      engine.advance(100);
      const p = P(engine);
      const c = p.contract as ContractState;
      const k = p.stages.indexOf('accumulate');
      const flags = c.cells.map((r) => status(r[k] as number) === DONE);
      const firstOpen = flags.findIndex((f) => !f);
      doneCount = flags.filter(Boolean).length;
      expect(firstOpen === -1 ? flags.length : firstOpen).toBe(doneCount); // finished rows always form a prefix
    }
    expect(doneCount).toBe(12);
  });

  it('closure helpers: a wrong accumulation is the root of everything after it in the chain', () => {
    const engine = fresh();
    const c = setContract(engine, 'ballistic-3', 6);
    finish(engine, ['lookup', 'multiply', 'accumulate', 'transcribe']);
    const stages = P(engine).stages;
    const acc = stages.indexOf('accumulate');
    const last = stages.length - 1;
    (c.cells[2] as number[])[acc] = DONE | ERR | BAD;
    expect(collectRoots(c, stages, 5, last)).toEqual([[2, acc]]);
    expect(collectRoots(c, stages, 1, last)).toEqual([]);
    const redo = forwardClosure(c, stages, [[2, acc]]).map(([r, k]) => `${r}.${k}`).sort();
    const expected = [2, 3, 4, 5].flatMap((r) => [`${r}.${acc}`, `${r}.${last}`]).sort();
    expect(redo).toEqual(expected);
  });
});

describe('prologue: errors and checkers', () => {
  /** A finished 5-row table where row 1's accumulation is wrong, so rows 1..4 are wrong from there on. */
  function brokenTable(seed: number, checker: string): Engine {
    const engine = fresh(seed);
    const p = P(engine);
    p.roster = [operator(checker, { kind: 'check', stage: 'transcribe' })];
    setContract(engine, 'ballistic-1', 5, 1);
    finish(engine, ['lookup', 'multiply', 'accumulate', 'transcribe']);
    setCell(engine, 1, 'accumulate', DONE | ERR | BAD);
    for (let r = 1; r < 5; r++) setCell(engine, r, 'transcribe', DONE | BAD);
    for (let r = 2; r < 5; r++) setCell(engine, r, 'accumulate', DONE | BAD);
    return engine;
  }

  it('an uncaught error propagates into every later accumulate value', () => {
    const engine = fresh();
    const p = P(engine);
    p.roster = [operator('ruth', { kind: 'work', stage: 'accumulate' })];
    setContract(engine, 'ballistic-3', 5);
    finish(engine, ['lookup', 'multiply']);
    setCell(engine, 0, 'accumulate', DONE);
    setCell(engine, 1, 'accumulate', DONE | ERR | BAD);
    run(engine, 30);
    for (let r = 2; r < 5; r++) {
      expect(cell(engine, r, 'accumulate') & BAD).toBe(BAD); // inherited, whatever Ruth did herself
      expect(cell(engine, r, 'multiply') & BAD).toBe(0); // other columns are untouched
    }
    expect(cell(engine, 0, 'accumulate') & BAD).toBe(0);
  });

  it('a checker that catches the error sends that row and every row depending on it back for redo', () => {
    let caught: Engine | null = null;
    for (let seed = 1; seed <= 6 && !caught; seed++) {
      const engine = brokenTable(seed, 'harold'); // catches 95% of what he checks
      run(engine, 12);
      if (engine.getState().eventLog.some((e) => e.kind === 'prologue/error-caught')) caught = engine;
    }
    expect(caught).not.toBeNull();
    const engine = caught as Engine;
    const p = P(engine);
    const event = engine.getState().eventLog.find((e) => e.kind === 'prologue/error-caught');
    expect(event?.data).toMatchObject({ row: 1, rootRows: [1], cleared: 8 });
    for (let r = 1; r < 5; r++) {
      expect(cellKind(cell(engine, r, 'accumulate'))).toBe('redo');
      expect(cellKind(cell(engine, r, 'transcribe'))).toBe('redo');
      expect(cell(engine, r, 'lookup')).toBe(DONE); // earlier columns stay
      expect(cell(engine, r, 'multiply')).toBe(DONE);
    }
    expect(cellKind(cell(engine, 0, 'transcribe'))).toBe('verified'); // the clean row before it passed its check
    expect(p.stats).toMatchObject({ errorsCaught: 1, cellsRedone: 8 });
  });

  it('a missed error is delivered and costs payout proportionally', () => {
    let delivered: Engine | null = null;
    for (let seed = 1; seed <= 30 && !delivered; seed++) {
      const engine = fresh(seed);
      const p = P(engine);
      p.roster = [operator('walt', { kind: 'check', stage: 'transcribe' })]; // catches only 55%
      setContract(engine, 'ballistic-1', 5, 1);
      finish(engine, ['lookup', 'multiply', 'accumulate', 'transcribe']);
      setCell(engine, 4, 'transcribe', DONE | ERR | BAD);
      run(engine, 40);
      if (p.deliveries.length > 0) delivered = engine;
    }
    expect(delivered).not.toBeNull();
    const d = P(delivered as Engine).deliveries[0];
    expect(d?.badRows).toBe(1);
    const base = T.contracts['ballistic-1'].payout;
    expect(d?.payout).toBe(Math.round(base * (1 - (1 / 5) * T.delivery.badRowPenalty)));
    expect(d?.payout).toBeLessThan(base);
  });

  it('a clean table pays in full and earns reputation', () => {
    const engine = fresh();
    const p = P(engine);
    p.roster = [operator('edna', { kind: 'check', stage: 'transcribe' })];
    setContract(engine, 'ballistic-1', 5, 1);
    finish(engine, ['lookup', 'multiply', 'accumulate', 'transcribe']);
    const before = cash(engine);
    run(engine, 60);
    expect(p.deliveries[0]?.payout).toBe(T.contracts['ballistic-1'].payout);
    expect(cash(engine)).toBeGreaterThan(before);
    expect(engine.getState().resources.reputation).toBe(T.delivery.cleanReputation);
  });
});

describe('prologue: metrics and bottleneck', () => {
  function staffed(stageDone: StageId[], rows: number, roster: OperatorState[]): PrologueState {
    const engine = fresh();
    const p = P(engine);
    p.roster = roster;
    setContract(engine, 'ballistic-3', rows);
    finish(engine, stageDone);
    p.metrics = computeMetrics(p);
    return p;
  }

  it('flags the stage whose queue cannot drain, and clears it when capacity is added', () => {
    const one = staffed(['lookup', 'multiply', 'accumulate'], 20, [operator('ruth', { kind: 'work', stage: 'transcribe' })]);
    expect(one.metrics.bottleneck).toBe('transcribe');
    const many = staffed(
      ['lookup', 'multiply', 'accumulate'],
      20,
      ['ruth', 'walt', 'edna'].map((id) => operator(id, { kind: 'work', stage: 'transcribe' })),
    );
    expect(many.metrics.bottleneck).toBeNull();
  });

  it('flags verification when finished rows pile up in front of one checker', () => {
    const p = staffed(['lookup', 'multiply', 'accumulate', 'transcribe'], 20, [operator('harold', { kind: 'check', stage: 'transcribe' })]);
    expect(p.metrics.bottleneck).toBe('verify');
    const verify = p.metrics.stages.find((s) => s.stage === 'verify');
    expect(verify?.queue).toBe(20);
    expect(verify?.capacity).toBe(T.operators.harold.checkSpeed);
  });

  it('an unstaffed first stage is the bottleneck while everything behind it starves', () => {
    const p = staffed([], 20, []);
    expect(p.metrics.bottleneck).toBe('lookup');
    expect(p.metrics.projectedFinishAt).toBeNull(); // cannot finish with nobody at work
  });

  it('projects the finish against the deadline', () => {
    const engine = fresh();
    const p = P(engine);
    for (const o of p.roster) {
      send(engine, 'prologue/assign', {
        operatorId: o.id,
        post: o.id === 'edna' ? { kind: 'check', stage: 'transcribe' } : { kind: 'work', stage: 'any' },
      });
    }
    expect(p.metrics.projectedFinishAt).not.toBeNull();
    expect(p.metrics.deadlineAt).toBe(T.contracts['ballistic-1'].deadlineSeconds);
    expect(p.metrics.slackSeconds).toBeCloseTo((p.metrics.deadlineAt as number) - (p.metrics.projectedFinishAt as number), 1);
    expect(p.metrics.slackSeconds).toBeGreaterThan(0); // the small table is comfortable
  });

  it('reports validated rows per minute', () => {
    const engine = fresh(7);
    runUntil(engine, createScriptedPlayer(engine), () => P(engine).deliveredTier >= 1, 120);
    expect(P(engine).metrics.validRowsPerMinute).toBeGreaterThan(0);
  });

  it('shows the observed error rate (caught / checked) and says when the sample is small', () => {
    const engine = fresh();
    const p = P(engine);
    p.roster = [operator('harold', { kind: 'check', stage: 'transcribe' })];
    setContract(engine, 'ballistic-3', 20);
    finish(engine, ['lookup', 'multiply', 'accumulate', 'transcribe']);
    // Row 3 is wrong (and so is everything after it in the chain); the rest are clean.
    for (let r = 3; r < 20; r++) setCell(engine, r, 'transcribe', DONE | BAD);
    setCell(engine, 3, 'transcribe', DONE | ERR | BAD);
    run(engine, 3);
    expect(p.metrics.errorRateSample).toBeLessThan(T.errorRateMinSample);
    expect(p.metrics.errorRateReliable).toBe(false);
    run(engine, 12);
    // Hidden errors are not what is shown: only what the checks actually found.
    expect(p.metrics.errorRate).toBe(Math.round((p.windows.caught.length / p.windows.checks.length) * 100) / 100);
    expect(p.metrics.errorRateSample).toBe(p.windows.checks.length);
  });
});

describe('prologue: commands', () => {
  it('assigning moves people between work, checking and nothing, and costs the cell in hand', () => {
    const engine = fresh();
    const p = P(engine);
    send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'lookup' } });
    run(engine, 0.5);
    const ruth = p.roster[0] as OperatorState;
    expect(ruth.target).not.toBeNull();
    expect(status(cell(engine, 0, 'lookup'))).toBe(1); // working
    expect(send(engine, 'prologue/assign', { operatorId: 'ruth', post: null }).ok).toBe(true);
    expect(ruth.target).toBeNull();
    expect(status(cell(engine, 0, 'lookup'))).toBe(0); // back in the queue
    expect(send(engine, 'prologue/assign', { operatorId: 'nobody', post: null }).ok).toBe(false);
    expect(send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'punch' } }).ok).toBe(false);
    expect(send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'check', stage: 'any' } }).ok).toBe(false);
  });

  it('several operators on one stage share its queue', () => {
    const engine = fresh();
    setContract(engine, 'ballistic-3', 20);
    for (const id of ['ruth', 'walt', 'edna']) send(engine, 'prologue/assign', { operatorId: id, post: { kind: 'work', stage: 'lookup' } });
    run(engine, 0.5);
    const rows = P(engine).roster.map((o) => o.target?.row);
    expect(new Set(rows).size).toBe(3);
  });

  it('hire and fire cost money, respect limits and release work in progress', () => {
    const engine = fresh();
    const p = P(engine);
    const before = cash(engine);
    expect(send(engine, 'prologue/hire', { operatorId: 'frances' }).ok).toBe(true);
    expect(cash(engine)).toBeCloseTo(before - T.hireFee, 1);
    expect(send(engine, 'prologue/hire', { operatorId: 'frances' }).ok).toBe(false); // already here
    expect(send(engine, 'prologue/hire', { operatorId: 'ghost' }).ok).toBe(false);
    engine.getState().resources.cash = 5;
    expect(send(engine, 'prologue/hire', { operatorId: 'harold' })).toEqual({ ok: false, error: 'prologue.error.notEnoughCash' });
    send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'lookup' } });
    run(engine, 0.5);
    expect(send(engine, 'prologue/fire', { operatorId: 'ruth' }).ok).toBe(true);
    expect(p.roster.some((o) => o.id === 'ruth')).toBe(false);
    expect(status(cell(engine, 0, 'lookup'))).toBe(0);
  });

  it('wages are paid continuously and a broke room works at half speed', () => {
    const engine = fresh();
    const before = cash(engine);
    run(engine, 10);
    const wages = T.operators.ruth.wage + T.operators.edna.wage + T.operators.walt.wage;
    expect(cash(engine)).toBeCloseTo(before - (wages * 10) / 60, 0);

    const needAfterHalfSecond = (money: number | null): { need: number; unpaid: boolean } => {
      const e = fresh();
      send(e, 'prologue/assign', { operatorId: 'walt', post: { kind: 'work', stage: 'lookup' } });
      if (money !== null) e.getState().resources.cash = money;
      run(e, 0.5);
      const p = P(e);
      return { need: (p.roster[2] as OperatorState).need, unpaid: p.unpaid };
    };
    const rich = needAfterHalfSecond(null);
    const poor = needAfterHalfSecond(0);
    expect(rich.unpaid).toBe(false);
    expect(poor.unpaid).toBe(true);
    expect(poor.need).toBeCloseTo(rich.need / T.unpaidSpeedFactor, 5);
  });

  it('the room can be paused on its own and resumed', () => {
    const engine = fresh();
    send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'lookup' } });
    send(engine, 'prologue/setPaused', { paused: true });
    const elapsed = P(engine).elapsed;
    const cashBefore = cash(engine);
    run(engine, 5);
    expect(P(engine).elapsed).toBe(elapsed);
    expect(cash(engine)).toBe(cashBefore);
    expect(P(engine).stats.cellsDone).toBe(0);
    send(engine, 'prologue/setPaused', { paused: false });
    run(engine, 5);
    expect(P(engine).elapsed).toBeGreaterThan(elapsed + 4);
  });

  it('contracts: only offered ones, one at a time, and a civilian alternative exists at every step', () => {
    const engine = fresh();
    const p = P(engine);
    expect(send(engine, 'prologue/acceptContract', { contractId: 'ballistic-2' })).toEqual({ ok: false, error: 'prologue.error.contractActive' });
    p.contract = null;
    expect(send(engine, 'prologue/acceptContract', { contractId: 'ballistic-2' })).toEqual({ ok: false, error: 'prologue.error.notOffered' });
    for (const tier of [2, 3, 4]) {
      const defs = Object.values(T.contracts).filter((c) => c.tier === tier);
      expect(defs.some((d) => d.category === 'military')).toBe(true);
      expect(defs.some((d) => d.category === 'civilian')).toBe(true);
    }
    p.offers = ['weather-2', 'ballistic-2'];
    expect(send(engine, 'prologue/acceptContract', { contractId: 'weather-2' }).ok).toBe(true);
    expect(P(engine).contract?.id).toBe('weather-2');
    expect(p.offers).toEqual([]);
  });
});

describe('prologue: calculator', () => {
  it('is locked at first, costs money and is given to one person at a time', () => {
    const engine = fresh();
    const p = P(engine);
    engine.getState().resources.cash = 1000;
    expect(send(engine, 'prologue/buy', { item: 'calculator' })).toEqual({ ok: false, error: 'prologue.error.locked' });
    p.deliveredTier = T.unlocks.calculatorDeliveredTier;
    expect(isUnlocked(p, 'calculator')).toBe(true);
    expect(send(engine, 'prologue/buy', { item: 'calculator' }).ok).toBe(true);
    expect(cash(engine)).toBeCloseTo(1000 - T.calculator.prices[0], 1);
    expect(p.calculators).toBe(1);
    expect(send(engine, 'prologue/equip', { operatorId: 'ruth', equipped: true }).ok).toBe(true);
    expect(send(engine, 'prologue/equip', { operatorId: 'walt', equipped: true })).toEqual({ ok: false, error: 'prologue.error.noFreeCalculator' });
    send(engine, 'prologue/equip', { operatorId: 'ruth', equipped: false });
    expect(send(engine, 'prologue/equip', { operatorId: 'walt', equipped: true }).ok).toBe(true);
  });

  it('multiplies its owner speed on the multiply stage only', () => {
    const outcome = (stage: StageId, withCalculator: boolean): { done: number; capacity: number } => {
      const engine = fresh();
      const p = P(engine);
      const ruth = operator('ruth', { kind: 'work', stage });
      ruth.calculator = withCalculator;
      p.roster = [ruth];
      setContract(engine, 'ballistic-3', 40);
      if (stage !== 'lookup') finish(engine, ['lookup']);
      run(engine, 20);
      const k = p.stages.indexOf(stage);
      const done = (p.contract as ContractState).cells.filter((r) => status(r[k] as number) === DONE).length;
      return { done, capacity: p.metrics.stages[k]?.capacity ?? 0 };
    };
    const plain = outcome('multiply', false);
    const fast = outcome('multiply', true);
    expect(fast.capacity / plain.capacity).toBeCloseTo(T.calculator.speedMultiplier, 1);
    expect(fast.done).toBeGreaterThan(plain.done * 2);
    // Lookups gain nothing from it.
    expect(outcome('lookup', true).capacity).toBe(outcome('lookup', false).capacity);
  });
});

describe('prologue: tabulator', () => {
  it('adds a punch stage before accumulate and automates accumulate', () => {
    const engine = fresh();
    const p = P(engine);
    engine.getState().resources.cash = 5000;
    expect(send(engine, 'prologue/buy', { item: 'tabulator' })).toEqual({ ok: false, error: 'prologue.error.locked' });
    p.calculators = 1; // unlocks it
    send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'accumulate' } });
    setContract(engine, 'ballistic-3', 6);
    finish(engine, ['lookup', 'multiply']);
    setCell(engine, 0, 'accumulate', DONE); // row 0 is already accumulated by hand
    setCell(engine, 1, 'multiply', PENDING);
    expect(send(engine, 'prologue/buy', { item: 'tabulator' }).ok).toBe(true);
    expect(cash(engine)).toBeCloseTo(5000 - T.tabulator.price, 0);
    expect(p.stages).toEqual(['lookup', 'multiply', 'punch', 'accumulate', 'transcribe']);
    expect(p.roster[0]?.post).toBeNull(); // Ruth was on accumulate: the machine took over
    expect(send(engine, 'prologue/assign', { operatorId: 'ruth', post: { kind: 'work', stage: 'accumulate' } })).toEqual({
      ok: false,
      error: 'prologue.error.stageAutomated',
    });
    // Rows already past the new stage are not sent back; the rest need their cards punched.
    expect(cell(engine, 0, 'punch')).toBe(DONE);
    expect(cell(engine, 2, 'punch')).toBe(PENDING);
    expect((p.contract as ContractState).cells.every((r) => r.length === 5)).toBe(true);
    expect(send(engine, 'prologue/buy', { item: 'tabulator' })).toEqual({ ok: false, error: 'prologue.error.soldOut' });
  });

  it('the machine accumulates alone, faster and almost without errors', () => {
    const accumulate = (tabulator: boolean): { seconds: number; wrong: number } => {
      const engine = fresh(3);
      const p = P(engine);
      engine.getState().resources.cash = 5000;
      p.calculators = 1;
      p.roster = tabulator ? [] : [operator('ruth', { kind: 'work', stage: 'accumulate' })];
      setContract(engine, 'ballistic-3', 60);
      finish(engine, ['lookup', 'multiply']);
      if (tabulator) {
        send(engine, 'prologue/buy', { item: 'tabulator' });
        finish(engine, ['punch']); // the cards are ready: only the accumulation is timed
      }
      const k = p.stages.indexOf('accumulate');
      const c = p.contract as ContractState;
      let seconds = 0;
      while (c.cells.some((r) => status(r[k] as number) !== DONE) && seconds < 300) {
        engine.advance(100);
        seconds += 0.1;
        assertInvariants(p);
      }
      return { seconds, wrong: c.cells.filter((r) => ((r[k] as number) & ERR) !== 0).length };
    };
    const byHand = accumulate(false);
    const machine = accumulate(true);
    expect(machine.seconds).toBeLessThan(byHand.seconds * 0.7);
    expect(machine.wrong).toBeLessThanOrEqual(1);
  });
});

describe('prologue: skip', () => {
  it('ends the prologue, grants cash and the team, and then refuses everything', () => {
    const engine = fresh();
    const before = cash(engine);
    expect(send(engine, 'prologue/skip').ok).toBe(true);
    const p = P(engine);
    expect(p.phase).toBe('skipped');
    expect(cash(engine)).toBeCloseTo(before + T.skip.bonusCash, 0);
    expect(p.calculators).toBe(T.skip.calculators);
    expect(p.tabulator.owned).toBe(true);
    expect(p.result).toMatchObject({ outcome: 'skipped', operatorTeam: true, cashBonus: T.skip.bonusCash, tabulator: true });
    expect(engine.getState().eventLog.some((e) => e.kind === 'prologue/skipped')).toBe(true);
    expect(send(engine, 'prologue/assign', { operatorId: 'ruth', post: null })).toEqual({ ok: false, error: 'prologue.error.notActive' });
    expect(send(engine, 'prologue/skip')).toEqual({ ok: false, error: 'prologue.error.notActive' });
    const elapsed = p.elapsed;
    run(engine, 5);
    expect(p.elapsed).toBe(elapsed);
    expect(cash(engine)).toBeCloseTo(before + T.skip.bonusCash, 0);
  });

  it('works before the room has even ticked, and leaves nobody worse off than a full run', () => {
    const skipped = createGame(1, testContent, [prologueSystem]);
    expect(send(skipped, 'prologue/skip').ok).toBe(true);
    const skipCash = cash(skipped);

    for (const seed of [1, 2, 3]) {
      const played = createGame(seed, testContent, [prologueSystem]);
      runUntil(played, createScriptedPlayer(played), () => P(played)?.phase === 'machine', 600);
      const p = P(played);
      expect(skipCash).toBeGreaterThanOrEqual(cash(played));
      expect(P(skipped).calculators).toBeGreaterThanOrEqual(p.calculators);
      expect(P(skipped).tabulator.owned).toBe(p.tabulator.owned);
    }
  });
});

describe('prologue: the scripted reasonable player', () => {
  function play(seed: number, offerIndex = 0): Engine {
    const engine = createGame(seed, testContent, [prologueSystem]);
    runUntil(engine, createScriptedPlayer(engine, { offerIndex }), () => P(engine)?.phase === 'machine', 600);
    return engine;
  }

  it('delivers the first table early, meets a bottleneck, and sees the machine arrive in 4 to 8 minutes', () => {
    const engine = createGame(2, testContent, [prologueSystem]);
    const player = createScriptedPlayer(engine);
    runUntil(engine, player, () => P(engine)?.phase === 'machine', 600);
    const p = P(engine);
    const firstDelivery = p.deliveries[0]?.at as number;
    expect(firstDelivery).toBeGreaterThan(30);
    expect(firstDelivery).toBeLessThan(75); // before 1:15
    expect(p.firstBottleneckAt).toBeGreaterThanOrEqual(90); // 1:30
    expect(p.firstBottleneckAt).toBeLessThanOrEqual(180); // 3:00
    expect(eventTimes(engine, 'prologue/bottleneck')[0]).toBeGreaterThanOrEqual(90);
    expect(p.elapsed).toBeGreaterThanOrEqual(240); // 4:00
    expect(p.elapsed).toBeLessThanOrEqual(480); // 8:00
    expect(eventTimes(engine, 'prologue/machine-arrived')).toHaveLength(1);
    expect(eventTimes(engine, 'prologue/machine-announced')).toHaveLength(1);
    expect(p.phase).toBe('machine');
    expect(p.result).toMatchObject({ outcome: 'machine', operatorTeam: true, tabulator: true });
    expect(p.deliveredTier).toBe(3);
    expect(p.calculators).toBeGreaterThanOrEqual(1);
    // The final table is too big for people: it is handed over unfinished.
    const arrival = engine.getState().eventLog.find((e) => e.kind === 'prologue/machine-arrived');
    expect(arrival?.data).toMatchObject({ reason: 'final-contract', contractId: 'ballistic-final' });
    expect((arrival?.data as { rowsVerified: number }).rowsVerified).toBeLessThan(T.contracts['ballistic-final'].rows / 4);
  });

  it('is structural, not lucky: every seed 1-24 delivers before 1:15, hits the first bottleneck in 1:30-3:00 and meets the machine in 4-8 minutes', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const engine = play(seed);
      const p = P(engine);
      expect(p.deliveries[0]?.at, `seed ${seed}`).toBeLessThan(75);
      expect(eventTimes(engine, 'prologue/bottleneck')[0], `seed ${seed}`).toBeGreaterThanOrEqual(90);
      expect(eventTimes(engine, 'prologue/bottleneck')[0], `seed ${seed}`).toBeLessThanOrEqual(180);
      expect(p.elapsed, `seed ${seed}`).toBeGreaterThanOrEqual(240);
      expect(p.elapsed, `seed ${seed}`).toBeLessThanOrEqual(480);
    }
  });

  it('the civilian alternative leads to the same end', () => {
    const p = P(play(4, 1));
    expect(p.deliveries.map((d) => d.contractId)).toEqual(['ballistic-1', 'weather-2', 'actuarial-3']);
    expect(p.phase).toBe('machine');
    expect(p.elapsed).toBeGreaterThanOrEqual(240);
    expect(p.elapsed).toBeLessThanOrEqual(480);
  });

  it('never breaks cell invariants along the way', () => {
    const engine = createGame(9, testContent, [prologueSystem]);
    const player = createScriptedPlayer(engine);
    for (let i = 0; i < 4000 && P(engine)?.phase !== 'machine'; i++) {
      player.act();
      engine.advance(100);
      const p = P(engine);
      if (p) assertInvariants(p);
    }
    expect(P(engine).phase).toBe('machine');
  });
});

describe('prologue: ending', () => {
  it('the machine arrives anyway if the player never finishes, so nobody gets stuck', () => {
    const engine = fresh();
    P(engine).elapsed = T.machine.autoArrivalSeconds - 0.05;
    run(engine, 1);
    const p = P(engine);
    expect(p.phase).toBe('machine');
    expect(engine.getState().eventLog.find((e) => e.kind === 'prologue/machine-arrived')?.data).toMatchObject({ reason: 'timeout' });
    const elapsed = p.elapsed;
    run(engine, 5);
    expect(p.elapsed).toBe(elapsed);
  });

  it('accepting the final contract announces the machine and it arrives after the delay', () => {
    const engine = fresh();
    const p = P(engine);
    p.contract = null;
    p.offers = ['census-final'];
    send(engine, 'prologue/acceptContract', { contractId: 'census-final' });
    expect(p.machineArrivesAt).toBeCloseTo(p.elapsed + T.machine.arrivalDelaySeconds, 5);
    run(engine, T.machine.arrivalDelaySeconds - 5);
    expect(p.phase).toBe('room');
    run(engine, 6);
    expect(p.phase).toBe('machine');
    expect(send(engine, 'prologue/hire', { operatorId: 'frances' })).toEqual({ ok: false, error: 'prologue.error.notActive' });
  });
});

describe('prologue: text', () => {
  it('every text the logic refers to has a Romanian default', () => {
    const keys = new Set<string>(Object.keys(PROLOGUE_KEYS_RO));
    const needed: string[] = [];
    const stages: string[] = ['lookup', 'multiply', 'punch', 'accumulate', 'transcribe', 'verify'];
    for (const stage of stages) needed.push(stageKey(stage, 'name'), stageKey(stage, 'desc'));
    for (const id of Object.keys(T.operators)) needed.push(operatorKey(id, 'name'), operatorKey(id, 'bio'));
    for (const id of Object.keys(T.contracts)) needed.push(contractKey(id, 'name'), contractKey(id, 'brief'));
    for (const item of ['calculator', 'tabulator']) needed.push(itemKey(item, 'name'), itemKey(item, 'desc'));
    for (const category of ['military', 'civilian']) needed.push(`prologue.contract.category.${category}`);
    const source = readFileSync(new URL('./system.ts', import.meta.url), 'utf8');
    for (const match of source.matchAll(/'(prologue\.error\.[A-Za-z]+)'/g)) needed.push(match[1] as string);
    expect(needed.filter((k) => !keys.has(k))).toEqual([]);
  });
});
