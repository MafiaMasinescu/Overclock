import type {
  AchievementDef, AchievementEvent, AchievementField, AchievementPredicate, AchievementScope, AchievementTrigger, SimContent,
} from '../../../content/schema';
import { integer, list, record, requireSave } from '../../save-validation';
import type { GameEvent, GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { playerEraId } from '../campaign/state';
import { readEconomyState } from '../economy';
import type { HardwareState } from '../hardware';

export interface AchievementMeta {
  readonly unlocked: readonly string[];
}

interface Progress {
  counts: Record<string, number | string[]>;
  complete: Record<AchievementScope, boolean>;
}

interface Frame {
  event?: GameEvent;
  field(name: AchievementField): unknown;
}

type EventTrigger = Extract<AchievementTrigger, { type: 'event' }>;
type AchievementContent = SimContent & { readonly achievements?: readonly AchievementDef[] };

function freshProgress(complete: boolean): Progress {
  return { counts: {}, complete: { run: complete, chapter: complete, generation: complete } };
}

export function readAchievementMeta(state: GameState): AchievementMeta | undefined {
  return (state.systems.meta as { achievements?: AchievementMeta } | undefined)?.achievements;
}

function metaSection(state: GameState): { achievements?: { unlocked: string[] } } {
  return (state.systems.meta ??= {}) as { achievements?: { unlocked: string[] } };
}

/** Boundary Reset can pass the previous run's meta into a fresh game. */
export function initAchievements(state: GameState, previous?: AchievementMeta): void {
  metaSection(state).achievements = { unlocked: [...new Set(previous?.unlocked)] };
  state.systems.achievements = freshProgress(true);
}

function property(value: unknown, key: string): unknown {
  return value !== null && typeof value === 'object' && Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key] : undefined;
}

function matches(predicate: AchievementPredicate, frame: Frame): boolean {
  const left = frame.field(predicate.field);
  const right = typeof predicate.value === 'object' ? frame.field(predicate.value.field) : predicate.value;
  switch (predicate.op) {
    case 'present': return left !== undefined && left !== null;
    case 'eq': return right !== undefined && left === right;
    case 'prefix': return typeof left === 'string' && typeof right === 'string' && left.startsWith(right);
    case 'includes': return Array.isArray(left) && left.includes(right);
    case 'includesPrefix':
      return Array.isArray(left) && typeof right === 'string' &&
        left.some((value) => typeof value === 'string' && value.startsWith(right));
    default:
      if (typeof left !== 'number' || typeof right !== 'number') return false;
      switch (predicate.op) {
        case 'lt': return left < right;
        case 'lte': return left <= right;
        case 'gt': return left > right;
        case 'gte': return left >= right;
      }
  }
}

function eventMatches(match: AchievementEvent, frame: Frame): boolean {
  return frame.event?.kind === match.kind && (match.where ?? []).every((test) => matches(test, frame));
}

function evaluateCount(trigger: EventTrigger, key: string, frame: Frame, progress: Progress): boolean {
  const { event, scope, count = 1, distinctBy, clearOn, removeOn, none } = trigger;
  const matched = eventMatches(event, frame);
  if (!scope) return matched;

  if (clearOn && eventMatches(clearOn, frame)) delete progress.counts[key];
  const previous = progress.counts[key];
  let total = 0;
  if (distinctBy) {
    const keys = Array.isArray(previous) ? previous : [];
    const value = frame.field(distinctBy);
    if (typeof value === 'string') {
      if (removeOn && eventMatches(removeOn, frame)) {
        const index = keys.indexOf(value);
        if (index >= 0) keys.splice(index, 1);
      }
      if (matched && (removeOn || keys.length < count) && !keys.includes(value)) keys.push(value);
    }
    if (keys.length > 0) progress.counts[key] = keys;
    else delete progress.counts[key];
    total = keys.length;
  } else {
    total = typeof previous === 'number' ? previous : 0;
    if (matched && total < count) progress.counts[key] = ++total;
  }
  return none ? progress.complete[scope] && total === 0 : total >= count;
}

function evaluate(trigger: AchievementTrigger, key: string, frame: Frame, progress: Progress): boolean {
  switch (trigger.type) {
    case 'event': return evaluateCount(trigger, key, frame, progress);
    case 'state': return trigger.where.every((test) => matches(test, frame));
    case 'all':
    case 'any': {
      // Update every count before evaluating the combination.
      const results = trigger.triggers.map((child, i) => evaluate(child, `${key}.${i}`, frame, progress));
      return trigger.type === 'all' ? results.every(Boolean) : results.some(Boolean);
    }
  }
}

export function createAchievementSystem(content: AchievementContent, allowDev = false): SimSystem & {
  observe(system: SimSystem): SimSystem;
} {
  const defs = content.achievements ?? [];
  const tasks = new Map(content.tasks?.map((task) => [task.id, task]));
  const research = new Map(content.research?.map((def) => [def.id, def]));
  const eras = new Map(content.eras.map((era) => [era.id, era.chapter]));
  const byKind = new Map<string, Set<AchievementDef>>();
  const counts = new Map<string, EventTrigger>();

  function collect(trigger: AchievementTrigger, key: string, def: AchievementDef): boolean {
    if (trigger.type === 'state') return true;
    if (trigger.type === 'event') {
      if (trigger.scope) counts.set(key, trigger);
      for (const match of [trigger.event, trigger.clearOn, trigger.removeOn]) {
        if (!match) continue;
        const matchingDefs = byKind.get(match.kind) ?? new Set();
        matchingDefs.add(def);
        byKind.set(match.kind, matchingDefs);
      }
      return !!trigger.scope;
    }
    const children = trigger.triggers.map((child, i) => collect(child, `${key}.${i}`, def));
    return trigger.type === 'all' ? children.every(Boolean) : children.some(Boolean);
  }
  const onTick = defs.filter((def) => collect(def.trigger, def.id, def));
  const enabled = (state: GameState) =>
    defs.length > 0 && (allowDev || (!state.flags.dev && !property(state.flags, 'devEverUsed')));

  function frameFor(state: GameState, event?: GameEvent): Frame {
    const data = event?.data;
    const taskId = property(data, 'taskId');
    const id = property(data, 'id');
    const task = typeof taskId === 'string' ? tasks.get(taskId) : undefined;
    return {
      ...(event && { event }),
      field(name) {
        const key = name.split('.')[1]!;
        switch (name) {
          case 'chapter': {
            const from = property(data, 'fromEraId') ?? property(data, 'eraId');
            return eras.get(typeof from === 'string' ? from : playerEraId(state));
          }
          case 'task.eraFrom': return task?.eraRange.from;
          case 'task.military': return task?.military;
          case 'task.tags': return task?.tags;
          case 'research.tree': return typeof id === 'string' ? research.get(id)?.tree : undefined;
          case 'state.reputation': return state.resources.reputation;
          case 'state.loanPrincipal': return readEconomyState(state)?.loanPrincipal ?? 0;
          case 'state.installedModules':
            return (state.systems.hardware as HardwareState | undefined)?.modules.map(({ defId }) => defId) ?? [];
          case 'event.obsoleteCount': {
            const modules = property(data, 'modules');
            return Array.isArray(modules) ? modules.filter((entry) => property(entry, 'classification') === 'obsolete').length : undefined;
          }
          default: return name.startsWith('challenge.') && event?.kind !== 'challenge/completed'
            ? undefined : property(data, key);
        }
      },
    };
  }

  function process(
    state: GameState, ctx: SimContext, candidates: Iterable<AchievementDef>, event?: GameEvent,
  ): void {
    // Older saves cannot prove absence before the interpreter started observing events.
    const progress = (state.systems.achievements ??= freshProgress(false)) as Progress;
    const frame = frameFor(state, event);
    for (const def of candidates) {
      if (readAchievementMeta(state)?.unlocked.includes(def.id) ||
        !evaluate(def.trigger, def.id, frame, progress)) continue;
      const meta = metaSection(state).achievements ??= { unlocked: [] };
      meta.unlocked.push(def.id);
      if (def.reward.type === 'cash' && ctx.canPostCashFlow?.({ extraGrants: def.reward.amount }) !== false) {
        state.resources.cash += def.reward.amount;
        ctx.recordCashFlow?.({ extraGrants: def.reward.amount });
      }
      // Cosmetics are owned through the unlocked achievement's reward id.
      ctx.emit('achievement/unlocked', { id: def.id, row: def.row, col: def.col });
    }
  }

  function track(state: GameState, ctx: SimContext): SimContext {
    if (ctx.projecting || !enabled(state)) return ctx;
    // Consume every emission once, including commands issued while paused and events evicted from the log.
    return { ...ctx, emit(kind, data) {
      ctx.emit(kind, data);
      const candidates = byKind.get(kind);
      if (candidates) process(state, ctx, candidates, { tick: state.tick, kind, data });

      const chapterEnded = kind === 'campaign/chapter-complete' || kind === 'calendar/jumped';
      if (!chapterEnded && kind !== 'campaign/transition') return;
      const progress = (state.systems.achievements ??= freshProgress(false)) as Progress;
      for (const [key, trigger] of counts) {
        if (trigger.scope === 'generation' || (chapterEnded && trigger.scope === 'chapter')) delete progress.counts[key];
      }
      progress.complete.generation = true;
      if (chapterEnded) progress.complete.chapter = true;
    } };
  }

  return {
    id: 'achievements',
    step(state, ctx) {
      if (onTick.length && enabled(state)) process(state, ctx, onTick);
    },
    observe(system) {
      if (!defs.length) return system;
      return {
        ...system,
        step(state, ctx, dt) { system.step(state, track(state, ctx), dt); },
        commands: Object.fromEntries(Object.entries(system.commands ?? {}).map(([type, handle]) => [
          type, ((state, cmd, ctx) => handle(state, cmd, track(state, ctx))) as typeof handle,
        ])),
      };
    },
    validateSave(state) {
      const meta = state.systems.meta;
      if (meta !== undefined) {
        const achievements = record(meta, 'meta').achievements;
        if (achievements !== undefined) {
          const ids = list(record(achievements, 'meta.achievements').unlocked, 'meta.achievements.unlocked');
          requireSave(ids.every((id) => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) &&
            ids.length === new Set(ids).size, 'meta.achievements.unlocked');
        }
      }
      if (state.systems.achievements === undefined) return;
      const progress = record(state.systems.achievements, 'achievements');
      const complete = record(progress.complete, 'achievements.complete');
      for (const scope of ['run', 'chapter', 'generation']) {
        requireSave(typeof complete[scope] === 'boolean', `achievements.complete.${scope}`);
      }
      for (const [key, value] of Object.entries(record(progress.counts, 'achievements.counts'))) {
        const trigger = counts.get(key);
        requireSave(trigger, `achievements.counts.${key}`);
        if (trigger.distinctBy) {
          const keys = list(value, `achievements.counts.${key}`);
          requireSave(keys.every((id) => typeof id === 'string') && keys.length === new Set(keys).size &&
            (trigger.removeOn || keys.length <= (trigger.count ?? 1)), `achievements.counts.${key}`);
        } else {
          integer(value, `achievements.counts.${key}`, 0, trigger.count ?? 1);
        }
      }
    },
  };
}
