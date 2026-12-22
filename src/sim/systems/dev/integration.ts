import type { ModuleDef, ModuleStats } from '../../../content/schema';
import { TICK_SECONDS } from '../../clock';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import { markHardwareDirty, type HardwareState } from '../hardware';
import { ensureDevState, readDevState, type DevContent } from './state';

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

export function createDevHardware(content: DevContent) {
  const events = new Map(content.events?.map((def) => [def.id, def.effects]));
  const endTick = (startedTick: number, durationSec: number) => startedTick + Math.ceil(durationSec / TICK_SECONDS) + 1;
  return {
    beforeStep(state: GameState, hw: HardwareState) {
      const dev = readDevState(state);
      if (!dev) return;
      let ambientDelta = 0;
      const active = dev.events.filter(({ id, startedTick }) => {
        let running = false;
        for (const effect of events.get(id) ?? []) {
          if (!('durationSec' in effect)) continue;
          const end = endTick(startedTick, effect.durationSec);
          if (state.tick >= end) {
            if (state.tick === end && effect.type === 'tempModStat') markHardwareDirty(state);
            continue;
          }
          running = true;
          if (effect.type === 'ambientHeat') ambientDelta += effect.deltaC;
        }
        return running;
      });
      const settings = ensureDevState(state);
      if (active.length !== dev.events.length) settings.events = active;
      hw.ambientC += ambientDelta - dev.ambientDelta;
      settings.ambientDelta = ambientDelta;
      if (dev.freezeHeat) resetHeat(hw);
      else if (dev.disableBreakdowns) resetBreakdown(hw);
    },
    modifyStats(state: GameState, def: ModuleDef, stats: ModuleStats): ModuleStats {
      const dev = readDevState(state);
      if (!dev) return stats;
      const modified = { ...stats };
      for (const { id, startedTick } of dev.events) {
        for (const effect of events.get(id) ?? []) {
          if (effect.type !== 'tempModStat' || state.tick >= endTick(startedTick, effect.durationSec)) continue;
          if (effect.target !== '*' && effect.target !== def.id &&
              !def.tags.some((tag) => effect.target === `tag:${tag}`)) continue;
          const value = modified[effect.stat];
          if (value !== undefined) modified[effect.stat] = value * effect.mul;
        }
      }
      if (dev.freezeHeat) modified.heat = 0;
      return modified;
    },
  };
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

export function withInfiniteMoney(content: DevContent): (system: SimSystem) => SimSystem {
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
