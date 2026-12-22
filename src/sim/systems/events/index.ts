import type { Content, ModuleDef, ModuleStats } from '../../../content/schema';
import { TICK_SECONDS } from '../../clock';
import type { CommandHandler } from '../../commands';
import type { SimContent } from '../../content';
import { nextInt, pickWeighted } from '../../rng';
import { knownIds } from '../../save-validation';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { playerEraId } from '../campaign/state';
import { markHardwareDirty, type HardwareState } from '../hardware';
import { isValidInEra } from '../tasks/offers';

const MIN_GAP_SECONDS = 240;
const MAX_GAP_SECONDS = 480;
const matches = (def: ModuleDef, target: string) =>
  target === '*' || target === def.id || def.tags.some((tag) => target === `tag:${tag}`);

interface ActiveEvent {
  id: string;
  startedTick: number;
}

interface EventsState {
  active?: ActiveEvent;
  ambientDelta: number;
  paid: Record<string, string[]>;
  schedule?: { eraId: string; nextTick: number; drawn: string[] };
}

function readEvents(state: GameState): EventsState | undefined {
  return state.systems.events as EventsState | undefined;
}

function ensureEvents(state: GameState): EventsState {
  return (state.systems.events ??= { ambientDelta: 0, paid: {} }) as EventsState;
}

function endTick(active: ActiveEvent, durationSec: number): number {
  return active.startedTick + Math.ceil(durationSec / TICK_SECONDS);
}

function nextTick(state: GameState): number {
  return state.tick + nextInt(state, MIN_GAP_SECONDS / TICK_SECONDS, MAX_GAP_SECONDS / TICK_SECONDS);
}

export function createEventSystem(content: SimContent & Partial<Pick<Content, 'events'>>, inChapter: (state: GameState) => boolean) {
  const defs = content.events ?? [];
  const byId = new Map(defs.map((def) => [def.id, def]));
  const eraIndex = new Map(content.eras.map(({ id }, index) => [id, index]));
  const eligible = new Map(content.eras.map(({ id }) => [id, defs.filter((def) => isValidInEra(def, id, eraIndex))]));
  const effectsOf = (active: ActiveEvent) => byId.get(active.id)!.effects;
  function liveEffects(state: GameState) {
    const active = readEvents(state)?.active;
    return active ? effectsOf(active).filter((effect) =>
      'durationSec' in effect && state.tick < endTick(active, effect.durationSec)) : [];
  }

  const trigger: CommandHandler = (state, { id }, ctx) => {
    const def = byId.get(id);
    if (!def) return { ok: false, error: 'unknown event' };
    const timed = def.effects.some((effect) => 'durationSec' in effect);
    if (timed) {
      const events = ensureEvents(state);
      if (events.active) ctx.emit('event/ended', { id: events.active.id });
      events.active = { id, startedTick: state.tick };
      if (state.systems.hardware) markHardwareDirty(state);
    }
    const grants = def.effects.some((effect) =>
      (effect.type === 'cash' || effect.type === 'reputation') && effect.amount > 0);
    const paid = grants ? (ensureEvents(state).paid[playerEraId(state)] ??= []) : undefined;
    const repeat = paid?.includes(id);
    if (paid && !repeat) paid.push(id);
    for (const effect of def.effects) {
      if (!('amount' in effect) || (repeat && effect.amount > 0)) continue;
      const grant = effect.type === 'cash' && effect.amount > 0 ? { extraGrants: effect.amount } : undefined;
      if (grant && ctx.canPostCashFlow?.(grant) === false) continue;
      const balance = state.resources[effect.type];
      const amount = effect.type === 'reputation' ? effect.amount : Math.max(effect.amount, -Math.max(0, balance));
      state.resources[effect.type] += amount;
      if (grant) ctx.recordCashFlow?.(grant);
    }
    ctx.emit('event/triggered', { id });
    if (!timed) ctx.emit('event/ended', { id });
    return { ok: true };
  };

  function endOutsideEra(state: GameState, ctx: SimContext): void {
    const saved = readEvents(state);
    if (!saved?.active) return;
    const { active } = saved;
    if (isValidInEra(byId.get(active.id)!, playerEraId(state), eraIndex)) return;
    delete saved.active;
    if (state.systems.hardware) markHardwareDirty(state);
    ctx.emit('event/ended', { id: active.id });
  }

  function expire(state: GameState, ctx: SimContext, events: EventsState, active: ActiveEvent): void {
    let running = false;
    for (const effect of effectsOf(active)) {
      if (!('durationSec' in effect)) continue;
      const end = endTick(active, effect.durationSec);
      if (state.tick < end) running = true;
      else if (state.tick === end && effect.type === 'tempModStat' && state.systems.hardware) markHardwareDirty(state);
    }
    if (!running) {
      delete events.active;
      ctx.emit('event/ended', { id: active.id });
    }
  }

  const system: SimSystem = {
    id: 'events',
    afterUpdate(state) {
      if (!defs.length || !inChapter(state)) return;
      const eraId = playerEraId(state);
      const saved = readEvents(state);
      if (saved?.schedule?.eraId === eraId) return;
      const pool = eligible.get(eraId)!;
      if (pool.length === 0) {
        if (saved) delete saved.schedule;
        return;
      }
      const drawn = saved?.schedule?.drawn.filter((id) => pool.some((def) => def.id === id)) ?? [];
      ensureEvents(state).schedule = { eraId, nextTick: nextTick(state), drawn };
    },
    step(state, ctx) {
      const saved = readEvents(state);
      if (saved?.active) expire(state, ctx, saved, saved.active);
      const schedule = saved?.schedule;
      if (!schedule || saved.active || state.tick < schedule.nextTick || !inChapter(state)) return;
      const pool = eligible.get(schedule.eraId)!;
      let candidates = pool.filter((def) => !schedule.drawn.includes(def.id));
      if (candidates.length === 0) {
        const last = schedule.drawn.at(-1);
        candidates = pool.length === 1 ? pool : pool.filter((def) => def.id !== last);
        schedule.drawn = [];
      }
      const { id } = pickWeighted(state, candidates, (def) => def.weight);
      trigger(state, { id }, ctx);
      schedule.drawn.push(id);
      schedule.nextTick = nextTick(state);
    },
    validateSave(state) {
      const saved = readEvents(state);
      if (saved?.active) knownIds([saved.active.id], byId, 'events.active');
      if (saved?.schedule) {
        knownIds([saved.schedule.eraId], eraIndex, 'events.schedule.eraId');
        knownIds(saved.schedule.drawn, byId, 'events.schedule.drawn');
      }
    },
  };

  return {
    system,
    trigger,
    endOutsideEra,
    activeId: (state: GameState) => readEvents(state)?.active?.id,
    moduleCostFactor(state: GameState, def: ModuleDef) {
      return liveEffects(state).reduce((factor, effect) =>
        effect.type === 'moduleCost' && matches(def, effect.target) ? factor * effect.mul : factor, 1);
    },
    applyAmbient(state: GameState, hw: HardwareState) {
      const events = readEvents(state);
      if (!events) return;
      let delta = 0;
      if (events.active) {
        for (const effect of effectsOf(events.active)) {
          if (effect.type === 'ambientHeat' && state.tick < endTick(events.active, effect.durationSec)) delta += effect.deltaC;
        }
      }
      hw.ambientC += delta - events.ambientDelta;
      events.ambientDelta = delta;
    },
    modifyStats(state: GameState, def: ModuleDef, stats: { -readonly [Stat in keyof ModuleStats]: ModuleStats[Stat] }) {
      for (const effect of liveEffects(state)) {
        if (effect.type !== 'tempModStat' || !matches(def, effect.target)) continue;
        const value = stats[effect.stat];
        if (value !== undefined) stats[effect.stat] = value * effect.mul;
      }
      return stats;
    },
  };
}
