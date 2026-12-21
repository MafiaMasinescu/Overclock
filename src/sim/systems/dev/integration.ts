import type { EventEffect } from '../../../content/schema';
import { TICK_SECONDS } from '../../clock';
import { coreHandlers } from '../../commands';
import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import { createHardwareSystem, ensureHardwareState, markHardwareDirty } from '../hardware';
import type { HardwareState } from '../hardware';
import type { NetworkSystem } from '../network';
import { jumpingOutOfTutorial } from './progress';
import { ensureDevState, readDevState } from './state';
import type { DevContent } from './state';

type StatEffect = Extract<EventEffect, { type: 'tempModStat' }>;

export function logDevUse(type: string, handler: CommandHandler): CommandHandler {
  return (state, cmd, ctx) => {
    const result = handler(state, cmd, ctx);
    if (result.ok) {
      Object.assign(state.flags, { devEverUsed: true });
      ctx.emit('dev/used', { command: type });
    }
    return result;
  };
}

// The engine already owns these handlers and rejects duplicate registrations.
// Decorate their existing behavior so legacy commands and dev/enable log usage too.
for (const type of ['dev/enable', 'dev/addResources', 'dev/setSpeedFree', 'dev/jumpToYear']) {
  coreHandlers[type] = logDevUse(type, coreHandlers[type]!);
}

export function resetHeat(hw: HardwareState): void {
  hw.temps.fill(hw.ambientC);
  hw.metrics.maxTempC = hw.ambientC;
  hw.metrics.avgTempC = hw.ambientC;
  hw.shutdownTimer = 0;
  hw.offline = false;
  hw.metrics.offline = false;
}

// Existing systems still check affordability and handle rewards. Give each
// operation working funds and keep earnings without debiting the saved balance.
function withInfiniteMoney<T>(state: GameState, reserve: number, enabled: boolean, run: () => T): T {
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

export function withDevSupport(content: DevContent, network: NetworkSystem): (system: SimSystem) => SimSystem {
  const events = new Map(content.events?.map((def) => [def.id, def]));
  const moduleReserve = (content.modules ?? []).reduce((max, def) => Math.max(max, def.cost), 1_000_000);
  const reserve = (content.research ?? []).reduce((max, def) => Math.max(max, def.costCash), moduleReserve);
  const placeUnlocked = createHardwareSystem(content.modules ?? []).commands!['hw/place']!;
  const prepare = network.connectivity.prepare.bind(network.connectivity);
  let statEffects: readonly StatEffect[] = [];
  let freeze = false;
  network.connectivity.prepare = (layout, hw) => {
    for (const module of layout) {
      // Physics and connectivity both consume the effective stats of this compiled layout.
      for (const effect of statEffects) {
        if (effect.target !== '*' && effect.target !== module.defId &&
          !module.def.tags.some((tag) => effect.target === `tag:${tag}`)) continue;
        const value = module.stats[effect.stat];
        if (value !== undefined) module.stats = { ...module.stats, [effect.stat]: value * effect.mul };
      }
      if (freeze) module.stats = { ...module.stats, heat: 0 };
    }
    prepare(layout, hw);
  };

  return (system) => {
    const commands = Object.fromEntries(Object.entries(system.commands ?? {}).map(([type, handle]) => {
      const wrapped: CommandHandler = (state, cmd, ctx) => {
        const dev = readDevState(state);
        return withInfiniteMoney(state, reserve, dev?.infiniteMoney === true, () => {
          const result = handle(state, cmd, ctx);
          if (type !== 'hw/place' || result.ok || !dev?.unlockedModules.includes(cmd.defId) ||
            result.error !== `module not available: ${cmd.defId}`) return result;
          const placed = placeUnlocked(state, cmd, ctx);
          if (placed.ok) network.step(state, ctx, 0);
          return placed;
        });
      };
      return [type, wrapped];
    }));

    return {
      ...system,
      commands,
      offCalendar: system.offCalendar && ((state) => jumpingOutOfTutorial.delete(state) || system.offCalendar!(state)),
      step(state, ctx, dt) {
        const dev = readDevState(state);
        withInfiniteMoney(state, reserve, dev?.infiniteMoney === true, () => {
          if (system.id !== 'hardware') {
            system.step(state, ctx, dt);
            return;
          }
          freeze = dev?.freezeHeat ?? false;
          if (!dev) {
            statEffects = [];
            system.step(state, ctx, dt);
            return;
          }
          const nextStats: StatEffect[] = [];
          let ambientDelta = 0;
          let statsExpired = false;
          // Re-triggering an event refreshes its timed effects.
          const active = dev.events.filter(({ id, startedTick }) => {
            let running = false;
            for (const effect of events.get(id)?.effects ?? []) {
              if (!('durationSec' in effect)) continue;
              const endTick = startedTick + Math.ceil(effect.durationSec / TICK_SECONDS) + 1;
              if (state.tick >= endTick) {
                statsExpired ||= state.tick === endTick && effect.type === 'tempModStat';
                continue;
              }
              running = true;
              if (effect.type === 'tempModStat') nextStats.push(effect);
              else ambientDelta += effect.deltaC;
            }
            return running;
          });
          const settings = ensureDevState(state);
          if (active.length !== dev.events.length) settings.events = active;
          statEffects = nextStats;
          if (!freeze && !statsExpired && ambientDelta === 0 && dev.ambientDelta === 0) {
            system.step(state, ctx, dt);
            return;
          }
          const hw = ensureHardwareState(state);
          if (statsExpired) markHardwareDirty(state);
          hw.ambientC += ambientDelta - settings.ambientDelta;
          settings.ambientDelta = ambientDelta;
          if (freeze) resetHeat(hw);
          const protection = hw.thermalProtection;
          if (freeze) hw.thermalProtection = false;
          try {
            system.step(state, ctx, dt);
          } finally {
            if (freeze) hw.thermalProtection = protection;
          }
        });
      },
    };
  };
}
