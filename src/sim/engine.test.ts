import { describe, expect, it } from 'vitest';
import { createGame, loadGame } from './engine';
import type { Command } from './commands';
import { nextFloat } from './rng';
import { LoadGameError, MAX_BACKLOG_TICKS } from './save-validation';
import type { SimSystem } from './systems';
import { assertJsonState, testContent } from './testkit';

const counter: SimSystem = {
  id: 'counter',
  step(state) {
    const s = (state.systems.counter ??= { n: 0 }) as { n: number };
    s.n += 1;
  },
};

describe('engine', () => {
  it('runs one tick per 100 ms at speed 1, 3 and 10', () => {
    for (const speed of [1, 3, 10]) {
      const engine = createGame(1, testContent, []);
      engine.dispatch({ type: 'setSpeed', speed });
      engine.advance(1000);
      expect(engine.getState().tick).toBe(10 * speed);
      expect(engine.getState().simSeconds).toBeCloseTo(speed);
    }
  });

  it('accumulates partial ticks across calls', () => {
    const engine = createGame(1, testContent, []);
    for (let i = 0; i < 10; i++) engine.advance(16);
    expect(engine.getState().tick).toBe(1);
  });

  it('does not advance while paused', () => {
    const engine = createGame(1, testContent, []);
    engine.dispatch({ type: 'setPaused', paused: true });
    engine.advance(5000);
    expect(engine.getState().tick).toBe(0);
    engine.dispatch({ type: 'setPaused', paused: false });
    engine.advance(100);
    expect(engine.getState().tick).toBe(1);
  });

  it('stops the current tick and frame on a system pause and discards queued time', () => {
    const make = () => createGame(1, testContent, [{
      id: 'pause',
      step(state) {
        if (state.tick === 3) state.paused = true;
      },
    }, counter]);
    const smallFrames = make();
    for (let i = 0; i < 10; i++) smallFrames.advance(100);
    const largeFrame = make();
    largeFrame.advance(50_050);
    expect(largeFrame.snapshot()).toBe(smallFrames.snapshot());
    expect(largeFrame.getState()).toMatchObject({ tick: 3, paused: true, systems: { counter: { n: 2 } } });
    largeFrame.dispatch({ type: 'setPaused', paused: false });
    largeFrame.advance(100);
    expect(largeFrame.getState().tick).toBe(4);
  });

  it('carries ticks at 1000x and preserves the same result after the backlog drains', () => {
    const fast = () => {
      const e = createGame(1, testContent, [counter]);
      e.dispatch({ type: 'dev/enable' });
      e.dispatch({ type: 'dev/setSpeedFree', speed: 1000 });
      return e;
    };
    const oneFrame = fast();
    const twoFrames = fast();
    oneFrame.advance(40.05);
    twoFrames.advance(20);
    twoFrames.advance(20.05);
    expect(oneFrame.getState().tick).toBe(300);
    expect(twoFrames.getState().tick).toBe(400);
    expect(oneFrame.stats.droppedTicks).toBe(0);

    const loaded = loadGame(oneFrame.snapshot(), testContent, [counter]);
    oneFrame.advance(0);
    loaded.advance(0);
    expect(loaded.snapshot()).toBe(oneFrame.snapshot());
    expect(oneFrame.snapshot()).toBe(twoFrames.snapshot());
  });

  it('counts only ticks discarded beyond the backlog limit', () => {
    const engine = createGame(1, testContent, []);
    engine.advance((300 + MAX_BACKLOG_TICKS + 7) * 100);
    expect(engine.getState().tick).toBe(300);
    expect(engine.stats.droppedTicks).toBe(7);
    while (engine.getState().pendingMs) engine.advance(0);
    expect(engine.getState().tick).toBe(300 + MAX_BACKLOG_TICKS);
  });

  it('notifies subscribers after ticks and successful dispatches, not otherwise', () => {
    const engine = createGame(1, testContent, []);
    let calls = 0;
    const off = engine.subscribe(() => calls++);
    engine.advance(10);
    expect(calls).toBe(0);
    engine.advance(100);
    expect(calls).toBe(1);
    engine.dispatch({ type: 'setPaused', paused: false });
    expect(calls).toBe(2);
    engine.dispatch({ type: 'dev/jumpToYear', year: 1950 });
    expect(calls).toBe(2);
    off();
    engine.advance(100);
    expect(calls).toBe(2);
  });

  it('runs systems in registry order every tick', () => {
    const order: string[] = [];
    const mk = (id: string): SimSystem => ({ id, step: () => void order.push(id) });
    const engine = createGame(1, testContent, [mk('b'), mk('a'), mk('c')]);
    engine.advance(200);
    expect(order).toEqual(['b', 'a', 'c', 'b', 'a', 'c']);
  });

  it('orders dependencies transitively and rejects cycles and unknown ids', () => {
    const order: string[] = [];
    const mk = (id: string, ...after: string[]): SimSystem => ({ id, after, step: () => void order.push(id) });
    const engine = createGame(1, testContent, [mk('tasks', 'hardware'), mk('hardware', 'network'), mk('network')]);
    engine.advance(100);
    expect(order).toEqual(['network', 'hardware', 'tasks']);
    expect(() => createGame(1, testContent, [mk('a', 'b'), mk('b', 'a')])).toThrow(/cycle/);
    expect(() => createGame(1, testContent, [mk('a', 'missing')])).toThrow(/unknown.*missing/);
  });

  it('lets systems register command handlers and rejects dev-prefixed ones without dev', () => {
    const sys: SimSystem = {
      id: 'x',
      step: () => {},
      commands: {
        'x/poke': (state) => {
          state.systems.x = 'poked';
          return { ok: true };
        },
        'dev/x': () => ({ ok: true }),
      },
    };
    const engine = createGame(1, testContent, [sys]);
    expect(engine.dispatch({ type: 'x/poke' })).toEqual({ ok: true });
    expect(engine.getState().systems.x).toBe('poked');
    expect(engine.dispatch({ type: 'dev/x' }).ok).toBe(false);
    expect(() => createGame(1, testContent, [sys, sys])).toThrow();
  });

  it('keeps only the last 200 events', () => {
    const noisy: SimSystem = { id: 'noisy', step: (_s, ctx) => ctx.emit('n') };
    const engine = createGame(1, testContent, [noisy]);
    engine.advance(25_000);
    const log = engine.getState().eventLog;
    expect(log).toHaveLength(200);
    expect(log[199]?.tick).toBe(250);
  });

  it('snapshots and reloads to an equal state that keeps running identically', () => {
    const rolling: SimSystem = { id: 'roll', step: (s) => void nextFloat(s) };
    const engine = createGame(9, testContent, [counter, rolling]);
    engine.dispatch({ type: 'dev/enable' });
    engine.dispatch({ type: 'dev/addResources', cash: 10 });
    engine.advance(3000);
    const json = engine.snapshot();
    expect(JSON.parse(json)).toEqual(engine.getState());

    const loaded = loadGame(json, testContent, [counter, rolling]);
    expect(loaded.snapshot()).toBe(json);
    engine.advance(1000);
    loaded.advance(1000);
    expect(loaded.snapshot()).toBe(engine.snapshot());
  });

  it('rejects saves with the wrong version or garbage', () => {
    const json = createGame(1, testContent, []).snapshot();
    const bad = JSON.stringify({ ...JSON.parse(json), version: 999 });
    expect(() => loadGame(bad, testContent, [])).toThrow(/version/);
    expect(() => loadGame('null', testContent, [])).toThrow();
    expect(() => loadGame('not json', testContent, [])).toThrow();
  });

  it('checks shape, ranges and era ids before returning a loaded engine', () => {
    const { calendar, ...withoutCalendar } = createGame(1, testContent, []).getState();
    const initial = { ...withoutCalendar, calendar };
    const invalid = [
      withoutCalendar,
      { ...initial, calendar: { ...calendar, eraId: 'missing' } },
      { ...initial, calendar: { ...calendar, dayOfYear: 366 } },
      { ...initial, tick: -1 },
      { ...initial, tick: 1, simSeconds: 100 },
      { ...initial, rng: 2 ** 31 },
      { ...initial, speed: 1001 },
      { ...initial, speed: 2 },
      { ...initial, resources: { ...initial.resources, cash: '500' } },
      { ...initial, eventLog: [{ kind: 'future', tick: 1 }] },
      { ...initial, systems: [] },
    ];
    for (const state of invalid) {
      expect(() => loadGame(JSON.stringify(state), testContent, [])).toThrow(LoadGameError);
      expect(() => loadGame(JSON.stringify(state), testContent, [])).toThrow(expect.objectContaining({ code: 'invalid-state' }));
    }
    expect(() => loadGame('{broken', testContent, [])).toThrow(expect.objectContaining({ code: 'invalid-json' }));
  });

  it.each([new Map(), new Set(), 1n, [undefined], NaN, Infinity, -Infinity].map((value) => ({ value })))(
    'rejects non-JSON data ($value) in systems and event payloads',
    ({ value }) => {
      const system: SimSystem = { id: 'json', step: (state, ctx) => {
        state.systems.json = { value };
        ctx.emit('json/probe', { value });
      } };
      const engine = createGame(1, testContent, [system]);
      engine.advance(100);
      const state = engine.getState();
      expect(() => assertJsonState(state.systems)).toThrow(TypeError);
      expect(() => assertJsonState(state.eventLog)).toThrow(TypeError);
      expect(() => engine.snapshot()).toThrow(/eventLog.0.data.value/);
      state.eventLog.length = 0;
      expect(() => engine.snapshot()).toThrow(/systems.json.value/);
    },
  );

  it('is deterministic: same seed, same commands at the same ticks, same state', () => {
    const rolling: SimSystem = { id: 'roll', step: (s) => void nextFloat(s) };
    const script: [number, Command][] = [
      [3, { type: 'setSpeed', speed: 3 }],
      [7, { type: 'dev/enable' }],
      [9, { type: 'dev/jumpToYear', year: 1955 }],
    ];
    const run = (chunk: number) => {
      const e = createGame(5, testContent, [counter, rolling]);
      for (let step = 0; step < 40; step++) {
        for (const [at, cmd] of script) if (at === step) e.dispatch(cmd);
        e.advance(chunk);
      }
      return e.snapshot();
    };
    expect(run(100)).toBe(run(100));
    expect(run(100)).not.toBe(createGame(6, testContent, []).snapshot());
  });
});
