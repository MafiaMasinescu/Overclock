import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { testContent } from './testkit';
import { createInitialState } from './state';
import type { SimContext } from './systems';

function setup() {
  const state = createInitialState(1, testContent);
  const ctx: SimContext = { content: testContent, emit: () => {} };
  return { state, ctx };
}

describe('commands', () => {
  it('setSpeed accepts 1/3/10 only outside dev mode', () => {
    const { state, ctx } = setup();
    for (const speed of [1, 3, 10]) expect(applyCommand(state, { type: 'setSpeed', speed }, ctx)).toEqual({ ok: true });
    expect(state.speed).toBe(10);
    expect(applyCommand(state, { type: 'setSpeed', speed: 7 }, ctx).ok).toBe(false);
    expect(state.speed).toBe(10);
  });

  it('setPaused toggles pause', () => {
    const { state, ctx } = setup();
    applyCommand(state, { type: 'setPaused', paused: true }, ctx);
    expect(state.paused).toBe(true);
  });

  it('rejects dev commands without the dev flag and accepts them with it', () => {
    const { state, ctx } = setup();
    const add = { type: 'dev/addResources', cash: 500, researchData: 5 } as const;
    expect(applyCommand(state, add, ctx).ok).toBe(false);
    expect(applyCommand(state, { type: 'dev/setSpeedFree', speed: 50 }, ctx).ok).toBe(false);
    expect(applyCommand(state, { type: 'dev/jumpToYear', year: 1955 }, ctx).ok).toBe(false);
    expect(state.resources.cash).toBe(0);

    expect(applyCommand(state, { type: 'dev/enable' }, ctx)).toEqual({ ok: true });
    expect(state.flags.dev).toBe(true);
    expect(applyCommand(state, add, ctx)).toEqual({ ok: true });
    expect(state.resources).toEqual({ cash: 500, researchData: 5, reputation: 0 });
    expect(applyCommand(state, { type: 'dev/setSpeedFree', speed: 50 }, ctx)).toEqual({ ok: true });
    expect(state.speed).toBe(50);
    expect(applyCommand(state, { type: 'dev/setSpeedFree', speed: 0 }, ctx).ok).toBe(false);
  });

  it('dev mode never turns back off', () => {
    const { state, ctx } = setup();
    applyCommand(state, { type: 'dev/enable' }, ctx);
    applyCommand(state, { type: 'dev/enable' }, ctx);
    expect(state.flags.dev).toBe(true);
  });

  it('jumpToYear switches to the era containing the year', () => {
    const { state, ctx } = setup();
    applyCommand(state, { type: 'dev/enable' }, ctx);
    expect(applyCommand(state, { type: 'dev/jumpToYear', year: 1955 }, ctx)).toEqual({ ok: true });
    expect(state.calendar).toMatchObject({ eraId: 'e2', year: 1955, dayOfYear: 1, overdue: false });
    applyCommand(state, { type: 'dev/jumpToYear', year: 1947 }, ctx);
    expect(state.calendar.eraId).toBe('e1');
    expect(applyCommand(state, { type: 'dev/jumpToYear', year: 2500 }, ctx).ok).toBe(false);
    expect(state.calendar.eraId).toBe('e1');
  });

  it('rejects unknown commands', () => {
    const { state, ctx } = setup();
    expect(applyCommand(state, { type: 'nope' }, ctx).ok).toBe(false);
    expect(applyCommand(state, { type: 'toString' }, ctx).ok).toBe(false);
  });
});
