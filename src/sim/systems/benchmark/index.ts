import type { CommandHandler, CommandResult } from '../../commands';
import type { BenchmarkDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import type { HardwareState } from '../hardware/types';
import { knownIds } from '../../save-validation';

export type { BenchmarkDef } from '../../../content/schema';

export interface BenchmarkResult {
  id: string;
  passed: boolean;
  elapsedSec: number;
  avgUsefulFlops: number;
  avgStability: number;
  maxTempC: number;
  reasons: string[];
}

interface ActiveBenchmark { id: string; elapsedSec: number; samples: number; usefulFlops: number; stability: number; maxTempC: number }
export interface BenchmarkState { active: ActiveBenchmark | null; certified: string[]; history: BenchmarkResult[] }

export const BENCHMARK_SYSTEM_ID = 'benchmark';

const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });
const defaultState = (): BenchmarkState => ({ active: null, certified: [], history: [] });
export function ensureBenchmarkState(state: GameState): BenchmarkState {
  return (state.systems[BENCHMARK_SYSTEM_ID] ??= defaultState()) as BenchmarkState;
}

interface BenchmarkOptions {
  startError?: (state: GameState, id: string) => string | undefined;
  sampleError?: (state: GameState, id: string) => string | undefined;
  sampleThroughput?: (state: GameState, id: string, flops: number) => number;
}

export function createBenchmarkSystem(defs: readonly BenchmarkDef[], options: BenchmarkOptions = {}): SimSystem {
  const byId = new Map(defs.map((def) => [def.id, def]));
  const start: CommandHandler = (state, cmd, ctx) => {
    const def = typeof cmd.id === 'string' ? byId.get(cmd.id) : undefined;
    if (!def) return fail(`unknown benchmark: ${String(cmd.id)}`);
    const error = options.startError?.(state, def.id);
    if (error) return fail(error);
    const bench = ensureBenchmarkState(state);
    if (bench.active) return fail('benchmark already running');
    bench.active = { id: def.id, elapsedSec: 0, samples: 0, usefulFlops: 0, stability: 0, maxTempC: 0 };
    ctx.emit('bench/started', { id: def.id });
    return OK;
  };
  const cancel: CommandHandler = (state, _cmd, ctx) => {
    const bench = ensureBenchmarkState(state);
    if (!bench.active) return fail('no benchmark running');
    const id = bench.active.id;
    bench.active = null;
    ctx.emit('bench/cancelled', { id });
    return OK;
  };

  return {
    id: BENCHMARK_SYSTEM_ID,
    validateSave: (state) => {
      const bench = state.systems[BENCHMARK_SYSTEM_ID] as BenchmarkState | undefined;
      if (bench) knownIds([...bench.certified, ...(bench.active ? [bench.active.id] : [])], byId, 'benchmark');
    },
    commands: { 'bench/start': start, 'bench/cancel': cancel },
    step(state, ctx, dt) {
      const bench = ensureBenchmarkState(state);
      const active = bench.active;
      if (!active) return;
      const def = byId.get(active.id)!;
      const hw = state.systems.hardware as HardwareState | undefined;
      const metrics = hw?.metrics;
      const shutdown = !!(hw?.offline || (hw?.shutdownTimer ?? 0) > 0);
      if (def.forbidShutdown !== false && shutdown) {
        bench.active = null;
        ctx.emit('bench/aborted', { id: active.id, reason: 'shutdown' });
        return;
      }
      const error = options.sampleError?.(state, def.id);
      if (error) {
        bench.active = null;
        ctx.emit('bench/aborted', { id: active.id, reason: error });
        return;
      }
      const temp = metrics?.maxTempC ?? 0;
      active.maxTempC = active.samples === 0 ? temp : Math.max(active.maxTempC, temp);
      active.samples += 1;
      active.elapsedSec += dt;
      const usefulFlops = metrics?.usefulFlops ?? 0;
      active.usefulFlops += options.sampleThroughput?.(state, active.id, usefulFlops) ?? usefulFlops;
      active.stability += metrics?.factors.stability ?? 0;
      if (active.elapsedSec < def.durationSec) return;

      const avgUsefulFlops = active.usefulFlops / active.samples;
      const avgStability = active.stability / active.samples;
      const maxTempC = active.maxTempC;
      const reasons: string[] = [];
      if (def.minAvgUsefulFlops !== undefined && avgUsefulFlops < def.minAvgUsefulFlops) reasons.push('usefulFlops');
      if (def.minStability !== undefined && avgStability < def.minStability) reasons.push('stability');
      if (def.maxTempC !== undefined && maxTempC > def.maxTempC) reasons.push('temperature');
      const result: BenchmarkResult = { id: active.id, passed: reasons.length === 0, elapsedSec: active.elapsedSec, avgUsefulFlops, avgStability, maxTempC, reasons };
      bench.history.push(result);
      if (bench.history.length > 10) bench.history.splice(0, bench.history.length - 10);
      bench.active = null;
      if (result.passed) {
        if (!bench.certified.includes(result.id)) bench.certified.push(result.id);
        ctx.emit('bench/passed', result);
      } else ctx.emit('bench/failed', result);
    },
  };
}
