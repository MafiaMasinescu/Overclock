import { describe, expect, it } from 'vitest';
import type { GameState } from '../../state';
import type { SimContext } from '../../systems';
import { CH0_BENCHMARKS, createBenchmarkSystem } from './index';
import type { BenchmarkDef } from './index';

function fixture(def: BenchmarkDef = { id: 'check', durationSec: 2, minAvgUsefulFlops: 10, minStability: 0.8, maxTempC: 80 }) {
  const hardware = { offline: false, shutdownTimer: 0, metrics: { usefulFlops: 20, maxTempC: 60, factors: { stability: 0.9 } } };
  const state = { systems: { hardware }, eventLog: [] } as unknown as GameState;
  const events: string[] = [];
  const ctx = { emit: (kind: string) => events.push(kind) } as unknown as SimContext;
  const system = createBenchmarkSystem([def]);
  const dispatch = (type: string, id?: string) => system.commands![type]!(state, { type, id }, ctx);
  const tick = (dt: number) => system.step(state, ctx, dt);
  return { state, hardware, events, system, dispatch, tick };
}

describe('benchmark system', () => {
  it('passes, certifies, and records averaged metrics', () => {
    const f = fixture();
    f.dispatch('bench/start', 'check');
    f.tick(1);
    f.tick(1);
    const result = (f.state.systems.benchmark as { history: { avgUsefulFlops: number }[]; certified: string[] }).history[0]!;
    expect(result.avgUsefulFlops).toBe(20);
    expect((f.state.systems.benchmark as { certified: string[] }).certified).toEqual(['check']);
    expect(f.events).toContain('bench/passed');
  });

  it('fails on temperature and on flops', () => {
    const hot = fixture();
    hot.hardware.metrics.maxTempC = 81;
    hot.dispatch('bench/start', 'check');
    hot.tick(2);
    expect((hot.state.systems.benchmark as { history: { reasons: string[] }[] }).history[0]!.reasons).toContain('temperature');
    const slow = fixture();
    slow.hardware.metrics.usefulFlops = 1;
    slow.dispatch('bench/start', 'check');
    slow.tick(2);
    expect((slow.state.systems.benchmark as { history: { reasons: string[] }[] }).history[0]!.reasons).toContain('usefulFlops');
  });

  it('aborts on shutdown and rejects a second start', () => {
    const f = fixture();
    expect(f.dispatch('bench/start', 'check').ok).toBe(true);
    expect(f.dispatch('bench/start', 'check').ok).toBe(false);
    f.hardware.offline = true;
    f.tick(1);
    expect(f.events).toContain('bench/aborted');
  });

  it('is deterministic and has the Chapter 0 durations', () => {
    const run = () => {
      const f = fixture();
      f.dispatch('bench/start', 'check');
      f.tick(2);
      return (f.state.systems.benchmark as { history: unknown[] }).history;
    };
    expect(run()).toEqual(run());
    expect(CH0_BENCHMARKS.map((d) => d.durationSec)).toEqual([15, 120]);
  });
});
