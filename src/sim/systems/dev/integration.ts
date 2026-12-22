import type { SimContent } from '../../content';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import type { HardwareState } from '../hardware';
import { readDevState } from './state';

export function resetBreakdown(hw: HardwareState): void {
  hw.shutdownTimer = 0;
  hw.offline = false;
  hw.metrics.offline = false;
}

export function resetHeat(hw: HardwareState): void {
  hw.temps.fill(hw.ambientC);
  hw.metrics.maxTempC = hw.ambientC;
  hw.metrics.avgTempC = hw.ambientC;
  resetBreakdown(hw);
}

// Existing systems still check affordability and handle rewards. Give each
// operation working funds and keep earnings without debiting the saved balance.
function withFunds<T>(state: GameState, reserve: number, enabled: boolean, run: () => T): T {
  if (!enabled) return run();
  const cash = state.resources.cash;
  const funds = Math.max(cash, reserve);
  state.resources.cash = funds;
  try {
    return run();
  } finally {
    state.resources.cash = cash + Math.max(0, state.resources.cash - funds);
  }
}

export function withInfiniteMoney(content: SimContent): (system: SimSystem) => SimSystem {
  const moduleReserve = (content.modules ?? []).reduce((max, def) => Math.max(max, def.cost), 1_000_000);
  const reserve = (content.research ?? []).reduce((max, def) => Math.max(max, def.costCash), moduleReserve);
  const run = <T>(state: GameState, apply: () => T) =>
    withFunds(state, reserve, readDevState(state)?.infiniteMoney === true, apply);
  return (system) => ({
    ...system,
    commands: Object.fromEntries(Object.entries(system.commands ?? {}).map(([type, handle]) => [
      type, (...args: Parameters<typeof handle>) => run(args[0], () => handle(...args)),
    ])),
    step: (state, ctx, dt) => run(state, () => system.step(state, ctx, dt)),
  });
}
