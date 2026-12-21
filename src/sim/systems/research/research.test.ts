import { describe, expect, it } from 'vitest';
import { CH0_RESEARCH } from '../../../content/ch0/research';
import type { ResearchDef } from '../../../content/schema';
import type { Engine } from '../../engine';
import { createGame } from '../../engine';
import { nextFloat, seedToRngState } from '../../rng';
import { createInitialState } from '../../state';
import { testContent } from '../../testkit';
import { chanceFor, collectModifiers, createResearchSystem, readResearchState, RESPEC_DELAY_SEC } from './index';

function node(over: Partial<ResearchDef> & Pick<ResearchDef, 'id'>): ResearchDef {
  return {
    tree: 'hardware',
    nameKey: 'test.name',
    descKey: 'test.desc',
    era: 'e1',
    costRD: 0,
    costCash: 0,
    timeSec: 10,
    prerequisites: [],
    successChance: 1,
    effects: [],
    ...over,
  };
}

const base = node({
  id: 'base',
  costRD: 10,
  costCash: 100,
  timeSec: 20,
  effects: [{ type: 'modStat', target: 'tag:compute', stat: 'compute', mul: 1.1 }],
});
const next = node({
  id: 'next',
  costRD: 5,
  prerequisites: ['base'],
  timeSec: 10,
  effects: [
    { type: 'modStat', target: 'tag:compute', stat: 'compute', mul: 1.2 },
    { type: 'unlockModule', id: 'm-x' },
  ],
});
const groupA = node({ id: 'group-a', costRD: 10, costCash: 100, timeSec: 2, exclusiveGroup: 'lab' });
const groupB = node({ id: 'group-b', costRD: 10, timeSec: 2, exclusiveGroup: 'lab' });
const gated = node({ id: 'gated', costRD: 1, timeSec: 1, requiresEvidence: ['ev-1'] });
const exp = node({
  id: 'exp',
  costRD: 20,
  timeSec: 5,
  successChance: 0.7,
  effects: [{ type: 'unlockFeature', feature: 'f-y' }],
});
const defs: ResearchDef[] = [base, next, groupA, groupB, gated, exp];

/** A dev-mode engine with the research system, 1000 cash and 1000 Research Data. */
function setup(seed = 1, list: readonly ResearchDef[] = defs): Engine {
  const engine = createGame(seed, testContent, [createResearchSystem(list)]);
  engine.dispatch({ type: 'dev/enable' });
  engine.dispatch({ type: 'dev/addResources', cash: 1000, researchData: 1000 });
  return engine;
}

function start(engine: Engine, id: string) {
  return engine.dispatch({ type: 'research/start', id });
}

/** Advances by game seconds, in chunks under the engine's 300-tick cap. */
function runSim(engine: Engine, simSeconds: number): void {
  let ticks = Math.round(simSeconds * 10);
  while (ticks > 0) {
    const chunk = Math.min(250, ticks);
    engine.advance((chunk * 100) / engine.getState().speed);
    ticks -= chunk;
  }
}

function research(engine: Engine) {
  return readResearchState(engine.getState());
}

function eventsOf(engine: Engine, kind: string) {
  return engine.getState().eventLog.filter((event) => event.kind === kind);
}

/** The first draws of the sim RNG for a seed. The research system draws one value per completion roll. */
function rollsOf(seed: number, count: number): number[] {
  const rng = { rng: seedToRngState(seed) };
  return Array.from({ length: count }, () => nextFloat(rng));
}

/** A seed where the first attempt (chance 0.7) fails and the second (chance 0.85) succeeds. */
function seedWithFailThenWin(): number {
  for (let seed = 1; seed < 10_000; seed++) {
    const [first, second] = rollsOf(seed, 2);
    if (first !== undefined && second !== undefined && first >= 0.7 && second >= 0.7 && second < 0.85) return seed;
  }
  throw new Error('no suitable seed');
}

describe('research start', () => {
  it('refuses missing prerequisites and charges nothing', () => {
    const engine = setup();
    expect(start(engine, 'next')).toEqual({ ok: false, error: expect.stringContaining('base') });
    expect(engine.getState().resources).toMatchObject({ cash: 1000, researchData: 1000 });
  });

  it('refuses unknown ids', () => {
    const engine = setup();
    expect(start(engine, 'nope')).toEqual({ ok: false, error: expect.stringContaining('unknown research') });
  });

  it('refuses when Research Data or cash is short, and charges nothing', () => {
    const engine = setup();
    engine.dispatch({ type: 'dev/addResources', cash: -950 }); // cash 50, RD 1000
    expect(start(engine, 'base')).toEqual({ ok: false, error: expect.stringContaining('cash') });
    engine.dispatch({ type: 'dev/addResources', cash: 950, researchData: -995 }); // cash 1000, RD 5
    expect(start(engine, 'base')).toEqual({ ok: false, error: expect.stringContaining('research data') });
    expect(engine.getState().resources).toMatchObject({ cash: 1000, researchData: 5 });
  });

  it('runs one research at a time', () => {
    const engine = setup();
    expect(start(engine, 'base')).toEqual({ ok: true });
    expect(start(engine, 'exp')).toEqual({ ok: false, error: expect.stringContaining('slot') });
    expect(start(engine, 'base')).toEqual({ ok: false, error: expect.stringContaining('already running') });
  });

  it('exclusive groups: a completed member locks the others', () => {
    const engine = setup();
    start(engine, 'group-a');
    runSim(engine, 2);
    expect(research(engine).completed).toEqual(['group-a']);
    expect(start(engine, 'group-b')).toEqual({ ok: false, error: expect.stringContaining('exclusive group lab') });
  });

  it('requires owned evidence; a missing evidence state counts as empty', () => {
    const engine = setup();
    expect(start(engine, 'gated')).toEqual({ ok: false, error: expect.stringContaining('ev-1') });
    engine.getState().systems.evidence = { owned: ['ev-other'] };
    expect(start(engine, 'gated')).toEqual({ ok: false, error: expect.stringContaining('ev-1') });
    engine.getState().systems.evidence = { owned: ['ev-1'] };
    expect(start(engine, 'gated')).toEqual({ ok: true });
  });
});

describe('research progress', () => {
  it('charges at start and completes after 20 game seconds at speed 1', () => {
    const engine = setup();
    expect(start(engine, 'base')).toEqual({ ok: true });
    expect(engine.getState().resources).toMatchObject({ cash: 900, researchData: 990 });
    expect(eventsOf(engine, 'research/started')).toHaveLength(1);

    engine.advance(19_900); // 199 ticks = 19.9 game s
    expect(research(engine).completed).toEqual([]);
    expect(research(engine).active[0]?.progressSec).toBeCloseTo(19.9, 6);

    engine.advance(100); // tick 200 = 20 game s
    expect(research(engine).completed).toEqual(['base']);
    expect(research(engine).active).toEqual([]);
    expect(eventsOf(engine, 'research/completed')).toEqual([expect.objectContaining({ tick: 200 })]);
  });

  it('takes the same game time at speed 10, in a tenth of the real time', () => {
    const engine = setup();
    engine.dispatch({ type: 'setSpeed', speed: 10 });
    start(engine, 'base');

    engine.advance(1_990); // 199 ticks at 10x
    expect(research(engine).completed).toEqual([]);

    engine.advance(10); // tick 200 = 20 game s, 2 real s after start
    expect(research(engine).completed).toEqual(['base']);
    expect(eventsOf(engine, 'research/completed')[0]?.tick).toBe(200);
    expect(engine.getState().simSeconds).toBeCloseTo(20);
  });

  it('scales progress by computeFactor', () => {
    const engine = setup();
    start(engine, 'base');
    research(engine).computeFactor = 0.5;
    runSim(engine, 39.9); // 399 ticks at half rate = 19.95 s
    expect(research(engine).completed).toEqual([]);
    engine.advance(100); // tick 400 = 20 s
    expect(research(engine).completed).toEqual(['base']);
  });

  it('cancel refunds half of both costs and frees the slot', () => {
    const engine = setup();
    start(engine, 'base');
    engine.advance(1_000); // 1 game s in
    expect(engine.dispatch({ type: 'research/cancel', id: 'base' })).toEqual({ ok: true });
    expect(engine.getState().resources).toMatchObject({ cash: 950, researchData: 995 });
    expect(research(engine).active).toEqual([]);
    expect(research(engine).completed).toEqual([]);
    expect(start(engine, 'exp')).toEqual({ ok: true });
  });

  it('cancel refuses an id that is not running', () => {
    const engine = setup();
    expect(engine.dispatch({ type: 'research/cancel', id: 'base' })).toEqual({
      ok: false,
      error: expect.stringContaining('not running'),
    });
  });
});

describe('experiments', () => {
  it('chanceFor adds 0.15 per failure and caps at 0.95', () => {
    expect(chanceFor(exp, 0)).toBe(0.7);
    expect(chanceFor(exp, 1)).toBeCloseTo(0.85);
    expect(chanceFor(exp, 2)).toBe(0.95);
    expect(chanceFor(exp, 9)).toBe(0.95);
  });

  it('a failure costs the Research Data, records Diagnostic Data and the next attempt has a higher chance', () => {
    const engine = setup(seedWithFailThenWin());
    start(engine, 'exp');
    runSim(engine, 5);

    expect(research(engine).completed).toEqual([]);
    expect(research(engine).diagnosticData).toEqual({ exp: 1 });
    expect(engine.getState().resources.researchData).toBe(980); // no refund on failure
    expect(eventsOf(engine, 'research/failed')).toEqual([
      expect.objectContaining({ data: { id: 'exp', chance: 0.7, diagnosticData: 1 } }),
    ]);

    // The second roll is between 0.7 and 0.85: it only succeeds because the chance rose to 0.85.
    expect(start(engine, 'exp')).toEqual({ ok: true });
    runSim(engine, 5);
    expect(research(engine).completed).toEqual(['exp']);
    expect(engine.getState().resources.researchData).toBe(960);
    expect(eventsOf(engine, 'research/failed')).toHaveLength(1);
    expect(eventsOf(engine, 'research/completed')).toHaveLength(1);
  });

  it('is deterministic with the same seed', () => {
    const run = (seed: number) => {
      const engine = setup(seed);
      for (let i = 0; i < 20 && research(engine).completed.length === 0; i++) {
        expect(start(engine, 'exp')).toEqual({ ok: true });
        runSim(engine, 5);
      }
      expect(research(engine).completed).toEqual(['exp']);
      expect(eventsOf(engine, 'research/failed')).toHaveLength(research(engine).diagnosticData.exp ?? 0);
      return engine.snapshot();
    };
    expect(run(42)).toBe(run(42));
  });
});

describe('respec', () => {
  it('is refused for a node that another node depends on', () => {
    const engine = setup();
    start(engine, 'base');
    runSim(engine, 20);
    start(engine, 'next');
    runSim(engine, 10);
    expect(research(engine).completed).toEqual(['base', 'next']);
    expect(engine.dispatch({ type: 'research/respec', id: 'base' })).toEqual({
      ok: false,
      error: expect.stringContaining('needed by: next'),
    });
    expect(research(engine).completed).toEqual(['base', 'next']);
  });

  it('is refused for a node that is not completed', () => {
    const engine = setup();
    expect(engine.dispatch({ type: 'research/respec', id: 'base' })).toEqual({
      ok: false,
      error: expect.stringContaining('not completed'),
    });
  });

  it('on a leaf: costs half the cash now, removes the node, refunds half the RD after the delay, and records history', () => {
    const engine = setup();
    start(engine, 'group-a'); // RD 990, cash 900
    runSim(engine, 2); // tick 20
    expect(research(engine).completed).toEqual(['group-a']);

    expect(engine.dispatch({ type: 'research/respec', id: 'group-a' })).toEqual({ ok: true });
    expect(engine.getState().resources).toMatchObject({ cash: 850, researchData: 990 });
    expect(research(engine).completed).toEqual([]);
    expect(research(engine).respec).toEqual({ id: 'group-a', remainingSec: RESPEC_DELAY_SEC });
    expect(research(engine).respecHistory).toEqual([{ id: 'group-a', tick: 20 }]);
    expect(start(engine, 'group-a')).toEqual({ ok: false, error: expect.stringContaining('respecced') });

    runSim(engine, RESPEC_DELAY_SEC - 1);
    expect(engine.getState().resources.researchData).toBe(990);
    runSim(engine, 1);
    expect(engine.getState().resources.researchData).toBe(995); // half of 10
    expect(research(engine).respec).toBeNull();
    expect(eventsOf(engine, 'research/respecced')).toHaveLength(1);
  });

  it('is refused when the cash is short, and the node stays completed', () => {
    const engine = setup();
    start(engine, 'group-a');
    runSim(engine, 2);
    engine.dispatch({ type: 'dev/addResources', cash: -900 }); // cash 0, cost is 50
    expect(engine.dispatch({ type: 'research/respec', id: 'group-a' })).toEqual({
      ok: false,
      error: expect.stringContaining('cash'),
    });
    expect(research(engine).completed).toEqual(['group-a']);
    expect(research(engine).respec).toBeNull();
  });
});

describe('collectModifiers', () => {
  it('is empty before the system has run', () => {
    const engine = setup();
    expect(collectModifiers(engine.getState(), defs)).toEqual({ statMultipliers: {}, unlockedModules: [], features: [] });
  });

  it('multiplies stats of completed nodes and lists the unlocks', () => {
    const engine = setup();
    start(engine, 'base');
    runSim(engine, 20);
    start(engine, 'next');
    runSim(engine, 10);
    const mods = collectModifiers(engine.getState(), defs);
    expect(mods.statMultipliers['tag:compute']?.compute).toBeCloseTo(1.32); // 1.1 * 1.2
    expect(mods.unlockedModules).toEqual(['m-x']);
    expect(mods.features).toEqual([]);
  });

  it('stacks across nodes, dedupes unlocks and ignores nodes that are not completed', () => {
    const list = [
      node({
        id: 'a',
        effects: [
          { type: 'modStat', target: '*', stat: 'heat', mul: 0.5 },
          { type: 'unlockModule', id: 'm' },
          { type: 'unlockFeature', feature: 'f' },
        ],
      }),
      node({
        id: 'b',
        effects: [
          { type: 'modStat', target: '*', stat: 'heat', mul: 0.5 },
          { type: 'modStat', target: 'm', stat: 'compute', mul: 2 },
          { type: 'unlockModule', id: 'm' },
        ],
      }),
      node({ id: 'c', effects: [{ type: 'modStat', target: '*', stat: 'heat', mul: 0.5 }] }),
    ];
    const engine = setup(1, list);
    start(engine, 'a');
    runSim(engine, 10);
    start(engine, 'b');
    runSim(engine, 10);
    const mods = collectModifiers(engine.getState(), list);
    expect(mods.statMultipliers['*']?.heat).toBeCloseTo(0.25); // 0.5 * 0.5, c not completed
    expect(mods.statMultipliers.m?.compute).toBe(2);
    expect(mods.unlockedModules).toEqual(['m']);
    expect(mods.features).toEqual(['f']);
  });
});

describe('definitions', () => {
  it('rejects duplicate research ids', () => {
    expect(() => createResearchSystem([base, base])).toThrow(/duplicate/);
  });

  it('accepts the Ch0 content', () => {
    expect(() => createResearchSystem(CH0_RESEARCH)).not.toThrow();
    expect(collectModifiers(createInitialState(1, testContent), CH0_RESEARCH).statMultipliers).toEqual({});
  });
});
