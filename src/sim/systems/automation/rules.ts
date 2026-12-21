import type { ProfileMode } from '../hardware';

export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Metric =
  | { kind: 'moduleTemperature'; uid: number }
  | { kind: 'zoneTemperature'; zone?: Zone }
  | { kind: 'taskDeadlineRemaining'; taskId: string }
  | { kind: 'usefulFlops' | 'memoryPressure' | 'powerHeadroom' | 'cash' | 'queueLength' | 'stability' };

const COMPARISONS = ['<', '<=', '==', '!=', '>=', '>'] as const;
export type Comparison = typeof COMPARISONS[number];

export type Condition =
  | { kind: 'compare'; metric: Metric; op: Comparison; value: number }
  | { kind: 'and' | 'or'; conditions: Condition[] }
  | { kind: 'not'; condition: Condition }
  | { kind: 'for'; seconds: number; condition: Condition };

/** Payloads match the existing commands. Each command validates its own gameplay constraints. */
export type Action =
  | { type: 'hw/setProfile'; profile: ProfileMode }
  | { type: 'hw/setManual'; freq: number; volt: number }
  | { type: 'hw/setThermalProtection'; enabled: boolean }
  | { type: 'task/hold' | 'task/resume'; taskId: string }
  | { type: 'task/setWeight'; taskId: string; weight: number }
  | { type: 'bench/start'; id: string }
  | { type: 'econ/takeLoan' | 'econ/repay'; amount: number };

export interface Rule {
  id: string;
  enabled: boolean;
  when: Condition;
  then: Action[];
  cooldownSec: number;
}

export const AUTOMATION_FEATURES = {
  rules: 'automation-rules',
  logic: 'automation-logic',
  not: 'automation-not',
  timers: 'automation-timers',
  capacity: 'automation-capacity',
} as const;

export function lockedCondition(condition: Condition, features: ReadonlySet<string>): string | undefined {
  switch (condition.kind) {
    case 'compare': return undefined;
    case 'and':
    case 'or':
      if (!features.has(AUTOMATION_FEATURES.logic)) return AUTOMATION_FEATURES.logic;
      for (const child of condition.conditions) {
        const locked = lockedCondition(child, features);
        if (locked) return locked;
      }
      return undefined;
    case 'not':
    case 'for': {
      const feature = condition.kind === 'not' ? AUTOMATION_FEATURES.not : AUTOMATION_FEATURES.timers;
      return features.has(feature) ? lockedCondition(condition.condition, features) : feature;
    }
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function integer(value: unknown, min: number): boolean {
  return finite(value) && Number.isSafeInteger(value) && value >= min;
}

function isMetric(value: unknown): value is Metric {
  if (!isRecord(value)) return false;
  switch (value.kind) {
    case 'moduleTemperature': return integer(value.uid, 1);
    case 'zoneTemperature': {
      const zone = value.zone;
      return zone === undefined || (isRecord(zone) && integer(zone.x, 0) && integer(zone.y, 0) &&
        integer(zone.w, 1) && integer(zone.h, 1));
    }
    case 'taskDeadlineRemaining': return isId(value.taskId);
    case 'usefulFlops':
    case 'memoryPressure':
    case 'powerHeadroom':
    case 'cash':
    case 'queueLength':
    case 'stability': return true;
    default: return false;
  }
}

function isCondition(value: unknown): value is Condition {
  if (!isRecord(value)) return false;
  switch (value.kind) {
    case 'compare':
      return isMetric(value.metric) && COMPARISONS.some((op) => op === value.op) && finite(value.value);
    case 'and':
    case 'or': return Array.isArray(value.conditions) && value.conditions.length >= 2 && value.conditions.every(isCondition);
    case 'not': return isCondition(value.condition);
    case 'for': return finite(value.seconds) && value.seconds > 0 && isCondition(value.condition);
    default: return false;
  }
}

function isAction(value: unknown): value is Action {
  if (!isRecord(value)) return false;
  switch (value.type) {
    case 'hw/setProfile': return ['eco', 'balanced', 'boost', 'manual'].some((mode) => mode === value.profile);
    case 'hw/setManual': return finite(value.freq) && finite(value.volt);
    case 'hw/setThermalProtection': return typeof value.enabled === 'boolean';
    case 'task/hold':
    case 'task/resume': return isId(value.taskId);
    case 'task/setWeight': return isId(value.taskId) && finite(value.weight);
    case 'bench/start': return isId(value.id);
    case 'econ/takeLoan':
    case 'econ/repay': return finite(value.amount);
    default: return false;
  }
}

/** Call after checking the payload is plain JSON. */
export function isRule(value: unknown): value is Rule {
  return isRecord(value) && isId(value.id) && typeof value.enabled === 'boolean' &&
    isCondition(value.when) && Array.isArray(value.then) && value.then.length > 0 && value.then.every(isAction) &&
    finite(value.cooldownSec) && value.cooldownSec >= 0;
}
