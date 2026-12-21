import { TICK_MS, TICK_SECONDS } from '../../clock';
import { applyCommand, type CommandHandler, type CommandHandlers, type CommandResult } from '../../commands';
import { assertJson } from '../../json';
import { integer, list, record, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { collectModifiers } from '../research';
import { evaluateCondition, readMetric } from './evaluate';
import { AUTOMATION_FEATURES, isRecord, isRule, lockedCondition, type Metric, type Rule } from './rules';

export { AUTOMATION_FEATURES } from './rules';
export type { Action, Comparison, Condition, Metric, Rule, Zone } from './rules';
export { toPseudoCode } from './pseudo-code';

export type AutomationCommand =
  | { type: 'automation/add'; rule: Rule }
  | { type: 'automation/update'; id: string; patch: Partial<Omit<Rule, 'id'>> }
  | { type: 'automation/remove'; id: string }
  | { type: 'automation/toggle'; id: string; enabled?: boolean }
  | { type: 'automation/reorder'; ids: string[] };

interface RuleEntry {
  rule: Rule;
  lastRunTick: number | null;
  trueSince: Record<string, number>;
}

export interface AutomationState {
  entries: RuleEntry[];
  lastSampleTick: number | null;
}

const SYSTEM_ID = 'automation';
const SAMPLE_TICKS = 1000 / TICK_MS;
const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });

export function readAutomationState(state: GameState): Readonly<AutomationState> | undefined {
  return state.systems[SYSTEM_ID] as AutomationState | undefined;
}

type FeatureSet = ReadonlySet<string>;

function automationFeatures(state: GameState, ctx: SimContext): Set<string> {
  return new Set(collectModifiers(state, ctx.content.research).features);
}

function ruleLimit(features: FeatureSet): number {
  return features.has(AUTOMATION_FEATURES.capacity) ? 6 : 3;
}

function cloneRule(input: unknown): Rule | undefined {
  try {
    assertJson(input);
    if (isRule(input)) return structuredClone(input);
  } catch {
    // Bad command input leaves the stored rule untouched.
  }
  return undefined;
}

function editRule(state: GameState, cmd: AutomationCommand, features: FeatureSet): CommandResult {
  const stored = readAutomationState(state);
  const entries = stored?.entries ?? [];
  if (cmd.type === 'automation/add') {
    const rule = cloneRule(cmd.rule);
    if (!rule) return fail('invalid automation rule');
    if (entries.some((entry) => entry.rule.id === rule.id)) return fail('duplicate automation rule id');
    if (entries.length >= ruleLimit(features)) return fail('automation rule limit reached');
    const locked = lockedCondition(rule.when, features);
    if (locked) return fail(`research required: ${locked}`);
    entries.push({ rule, lastRunTick: null, trueSince: {} });
    if (!stored) state.systems[SYSTEM_ID] = { entries, lastSampleTick: null } satisfies AutomationState;
    return OK;
  }
  if (cmd.type === 'automation/reorder') {
    const ids = cmd.ids;
    if (!Array.isArray(ids) || ids.length !== entries.length || new Set(ids).size !== ids.length) {
      return fail('reorder requires every automation rule id exactly once');
    }
    const byId = new Map(entries.map((entry) => [entry.rule.id, entry]));
    if (![...ids].every((id) => byId.has(id))) return fail('unknown automation rule id');
    if (stored) stored.entries.splice(0, entries.length, ...ids.map((id) => byId.get(id)!));
    return OK;
  }
  const index = entries.findIndex((entry) => entry.rule.id === cmd.id);
  const entry = entries[index];
  if (!entry) return fail('unknown automation rule id');
  switch (cmd.type) {
    case 'automation/remove': entries.splice(index, 1); return OK;
    case 'automation/toggle': {
      if (cmd.enabled !== undefined && typeof cmd.enabled !== 'boolean') return fail('enabled must be a boolean');
      const enabled = cmd.enabled ?? !entry.rule.enabled;
      if (enabled) {
        const locked = lockedCondition(entry.rule.when, features);
        if (locked) return fail(`research required: ${locked}`);
      }
      if (enabled !== entry.rule.enabled) entry.trueSince = {};
      entry.rule.enabled = enabled;
      return OK;
    }
    case 'automation/update': {
      if (!isRecord(cmd.patch)) return fail('invalid automation rule patch');
      const rule = cloneRule({ ...entry.rule, ...cmd.patch, id: entry.rule.id });
      if (!rule) return fail('invalid automation rule');
      const locked = lockedCondition(rule.when, features);
      if (locked) return fail(`research required: ${locked}`);
      if (Object.hasOwn(cmd.patch, 'when') || rule.enabled !== entry.rule.enabled) entry.trueSince = {};
      entry.rule = rule;
      return OK;
    }
  }
}

function validateSave(state: GameState): void {
  const value = state.systems[SYSTEM_ID];
  if (value === undefined) return;
  const saved = record(value, 'automation');
  const sample = saved.lastSampleTick === null ? 0 : integer(saved.lastSampleTick, 'automation.lastSampleTick', 0, state.tick);
  requireSave(sample % SAMPLE_TICKS === 0, 'automation.lastSampleTick');
  const ids = new Set<string>();
  for (const value of list(saved.entries, 'automation.entries')) {
    const entry = record(value, 'automation entry');
    requireSave(isRule(entry.rule) && !ids.has(entry.rule.id), 'automation rule');
    ids.add(entry.rule.id);
    if (entry.lastRunTick !== null) {
      const tick = integer(entry.lastRunTick, 'automation.lastRunTick', SAMPLE_TICKS, sample);
      requireSave(tick % SAMPLE_TICKS === 0, 'automation.lastRunTick');
    }
    for (const [path, tick] of Object.entries(record(entry.trueSince, 'automation.trueSince'))) {
      requireSave(/^0(?:\.\d+)*$/.test(path), 'automation timer path');
      requireSave(integer(tick, 'automation timer tick', SAMPLE_TICKS, sample) % SAMPLE_TICKS === 0, 'automation timer tick');
    }
  }
}

/** Standalone consumers can supply their own handlers. The full game dispatches through the engine. */
export function createAutomationSystem(
  handlers?: CommandHandlers,
  addFeatures?: (state: GameState, features: Set<string>) => void,
): SimSystem {
  const featuresFor = (state: GameState, ctx: SimContext) => {
    const features = automationFeatures(state, ctx);
    addFeatures?.(state, features);
    return features;
  };
  const edit: CommandHandler = (state, cmd: AutomationCommand, ctx) => {
    const features = featuresFor(state, ctx);
    if (!features.has(AUTOMATION_FEATURES.rules)) return fail(`research required: ${AUTOMATION_FEATURES.rules}`);
    return editRule(state, cmd, features);
  };
  return {
    id: SYSTEM_ID,
    validateSave,
    commands: {
      'automation/add': edit,
      'automation/update': edit,
      'automation/remove': edit,
      'automation/toggle': edit,
      'automation/reorder': edit,
    },
    step(state, ctx) {
      const stored = state.systems[SYSTEM_ID] as AutomationState | undefined;
      if (!stored?.entries.length || state.tick % SAMPLE_TICKS !== 0 || state.tick === stored.lastSampleTick) return;
      const continuous = stored.lastSampleTick === state.tick - SAMPLE_TICKS;
      stored.lastSampleTick = state.tick;
      const features = featuresFor(state, ctx);
      const limit = features.has(AUTOMATION_FEATURES.rules) ? ruleLimit(features) : 0;
      const read = (metric: Metric) => readMetric(state, ctx.content, metric);

      // Reordering defines priority. Earlier commands can change the state seen by later rules.
      for (const [index, entry] of stored.entries.entries()) {
        const { rule } = entry;
        if (index >= limit || !rule.enabled || lockedCondition(rule.when, features)) {
          entry.trueSince = {};
          continue;
        }
        if (!continuous) entry.trueSince = {};
        if (!evaluateCondition(rule.when, read, state.tick, entry.trueSince)) continue;
        if (entry.lastRunTick !== null && (state.tick - entry.lastRunTick) * TICK_SECONDS < rule.cooldownSec) continue;

        entry.lastRunTick = state.tick;
        for (const action of rule.then) {
          const result = handlers ? applyCommand(state, action, ctx, handlers) :
            ctx.dispatch?.(action) ?? fail('automation command dispatch unavailable');
          if (!result.ok) ctx.emit('automation/failed', { id: rule.id, action: action.type, reason: result.error });
        }
      }
    },
  };
}
