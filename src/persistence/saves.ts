import { loadGame, SIM_VERSION } from '../sim';
import type { Engine, GameState, SimContent, SimSystem } from '../sim';
import { CURRENT_SAVE_VERSION, MIGRATIONS, migrateRecord } from './migrations';
import type { KeyValueStore } from './store';

export const SAVE_FORMAT = 'overclock-save' as const;
const KEY_PREFIX = 'overclock.save.';

export const AUTOSAVE_SLOTS = ['autosave-1', 'autosave-2', 'autosave-3'] as const;
export const MANUAL_SLOTS = ['slot-1', 'slot-2', 'slot-3'] as const;
export const SLOT_IDS = [...AUTOSAVE_SLOTS, ...MANUAL_SLOTS] as const;
export type SlotId = (typeof SLOT_IDS)[number];
export type AutosaveSlotId = (typeof AUTOSAVE_SLOTS)[number];

/** Enough to show a save in a list without loading its state. */
export interface SavePreview {
  year: number;
  eraId: string;
  cash: number;
  /** Sim seconds (speed-scaled game time). The sim does not track wall-clock playtime. */
  playtimeSec: number;
  dev: boolean;
}

/** What is written to storage and to export files. */
export interface SaveRecord {
  format: typeof SAVE_FORMAT;
  saveVersion: number;
  simVersion: number;
  /** Wall-clock time of the save (ISO 8601). Lives only here, never inside `state`. */
  createdAt: string;
  label?: string;
  preview: SavePreview;
  state: GameState;
}

/** A record that passed the envelope checks. `state` stays unverified until `loadRecord` checks it against the content. */
type ParsedRecord = Omit<SaveRecord, 'format' | 'state'> & { state: unknown };

export type SaveError =
  | 'corrupt'
  | 'wrong-format'
  | 'unsupported-version'
  | 'quota'
  | 'storage'
  | 'read-failed'
  | 'empty-slot'
  | 'invalid-slot';

export interface SaveFailure {
  ok: false;
  error: SaveError;
  /** For logs and developers. Never shown to players; the UI maps `error` to i18n keys. */
  detail?: string;
}

export type SaveOutcome = { ok: true; slotId: SlotId } | SaveFailure;
export type DeleteOutcome = { ok: true } | SaveFailure;
export type LoadOutcome = { ok: true; engine: Engine } | SaveFailure;

export interface ReadableSave {
  slotId: SlotId;
  damaged: false;
  label?: string;
  createdAt: string;
  preview: SavePreview;
}

/** A non-empty slot that cannot be read. No preview; the UI can offer Delete. */
export interface DamagedSave {
  slotId: SlotId;
  damaged: true;
  error: SaveError;
}

export type SaveSummary = ReadableSave | DamagedSave;

const fail = (error: SaveError, detail?: string): SaveFailure => ({ ok: false, error, detail });
const keyFor = (slotId: SlotId): string => `${KEY_PREFIX}${slotId}`;
const isSlotId = (value: string): value is SlotId => (SLOT_IDS as readonly string[]).includes(value);
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const QUOTA_NAMES = ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'];
const QUOTA_CODES = [22, 1014];

function isQuotaError(error: unknown): boolean {
  if (!isPlainObject(error)) return false;
  return QUOTA_NAMES.includes(String(error.name)) || QUOTA_CODES.includes(Number(error.code));
}

function previewOf(state: GameState): SavePreview {
  return {
    year: state.calendar.year,
    eraId: state.calendar.eraId,
    cash: state.resources.cash,
    playtimeSec: state.simSeconds,
    dev: state.flags.dev,
  };
}

function buildRecord(engine: Engine, label?: string): SaveRecord {
  // A parsed copy, so the record never shares objects with the live state.
  const state = JSON.parse(engine.snapshot()) as GameState;
  return {
    format: SAVE_FORMAT,
    saveVersion: CURRENT_SAVE_VERSION,
    simVersion: SIM_VERSION,
    createdAt: new Date().toISOString(),
    label,
    preview: previewOf(state),
    state,
  };
}

function writeSlot(store: KeyValueStore, slotId: SlotId, record: SaveRecord): SaveOutcome {
  try {
    store.set(keyFor(slotId), JSON.stringify(record));
  } catch (error) {
    // A failed setItem leaves the previous value in place.
    return fail(isQuotaError(error) ? 'quota' : 'storage', String(error));
  }
  return { ok: true, slotId };
}

function isPreview(value: unknown): value is SavePreview {
  return (
    isPlainObject(value) &&
    typeof value.year === 'number' &&
    typeof value.eraId === 'string' &&
    typeof value.cash === 'number' &&
    typeof value.playtimeSec === 'number' &&
    typeof value.dev === 'boolean'
  );
}

function checkEnvelope(raw: Record<string, unknown>): { ok: true; record: ParsedRecord } | SaveFailure {
  const { simVersion, createdAt, label, preview, state } = raw;
  if (typeof simVersion !== 'number') return fail('corrupt', 'simVersion is missing');
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) {
    return fail('corrupt', 'createdAt is not a date');
  }
  if (label !== undefined && typeof label !== 'string') return fail('corrupt', 'label must be a string');
  if (!isPreview(preview)) return fail('corrupt', 'preview is missing or malformed');
  if (!isPlainObject(state)) return fail('corrupt', 'state is not an object');
  return {
    ok: true,
    record: { saveVersion: CURRENT_SAVE_VERSION, simVersion, createdAt, label, preview, state },
  };
}

function parseRecord(text: string): { ok: true; record: ParsedRecord } | SaveFailure {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return fail('corrupt', `not JSON: ${String(error)}`);
  }
  if (!isPlainObject(value)) return fail('corrupt', 'not a save object');
  if (value.format !== SAVE_FORMAT) return fail('wrong-format', `format is ${String(value.format)}`);
  const migrated = migrateRecord(value, CURRENT_SAVE_VERSION, MIGRATIONS);
  if (!migrated.ok) return migrated;
  return checkEnvelope(migrated.record);
}

function readRecord(store: KeyValueStore, slotId: SlotId): { ok: true; record: ParsedRecord } | SaveFailure {
  let text: string | null;
  try {
    text = store.get(keyFor(slotId));
  } catch (error) {
    return fail('storage', String(error));
  }
  if (text === null) return fail('empty-slot');
  return parseRecord(text);
}

/** Checks what the engine needs before first use. `loadGame` only checks the version. */
function isGameStateShaped(value: unknown, content: SimContent): value is GameState {
  if (!isPlainObject(value)) return false;
  const { tick, speed, paused, calendar, resources, flags, eventLog, systems } = value;
  if (typeof tick !== 'number' || typeof speed !== 'number' || typeof paused !== 'boolean') return false;
  if (!isPlainObject(calendar) || typeof calendar.year !== 'number' || typeof calendar.eraId !== 'string') {
    return false;
  }
  const eraId = calendar.eraId;
  if (!content.eras.some((era) => era.id === eraId)) return false;
  return isPlainObject(resources) && isPlainObject(flags) && Array.isArray(eventLog) && isPlainObject(systems);
}

function loadRecord(record: ParsedRecord, content: SimContent, systems: SimSystem[]): LoadOutcome {
  if (record.simVersion !== SIM_VERSION) {
    return fail('unsupported-version', `save made by sim version ${record.simVersion}, this build runs ${SIM_VERSION}`);
  }
  const { state } = record;
  if (isPlainObject(state) && state.version !== SIM_VERSION) {
    return fail('unsupported-version', `state version ${String(state.version)}, this build runs ${SIM_VERSION}`);
  }
  if (!isGameStateShaped(state, content)) return fail('corrupt', 'state is missing required fields');
  try {
    return { ok: true, engine: loadGame(JSON.stringify(state), content, systems) };
  } catch (error) {
    return fail('corrupt', String(error));
  }
}

/** Picks the autosave slot to overwrite: an empty or unreadable one first, otherwise the one with the oldest createdAt. */
function pickAutosaveSlot(store: KeyValueStore): AutosaveSlotId {
  let target: AutosaveSlotId = 'autosave-1';
  let oldest = Number.POSITIVE_INFINITY;
  for (const slotId of AUTOSAVE_SLOTS) {
    const read = readRecord(store, slotId);
    const savedAt = read.ok ? Date.parse(read.record.createdAt) : Number.NEGATIVE_INFINITY;
    if (savedAt < oldest) {
      oldest = savedAt;
      target = slotId;
    }
  }
  return target;
}

export function saveToSlot(store: KeyValueStore, slotId: SlotId, engine: Engine, label?: string): SaveOutcome {
  if (!isSlotId(slotId)) return fail('invalid-slot', String(slotId));
  return writeSlot(store, slotId, buildRecord(engine, label));
}

/** Writes to the autosave slot that holds the oldest save (rotation across autosave-1..3). */
export function autosave(store: KeyValueStore, engine: Engine): SaveOutcome {
  return writeSlot(store, pickAutosaveSlot(store), buildRecord(engine));
}

/** Readable saves newest first, then damaged slots in slot order. Empty slots are not listed. */
export function listSaves(store: KeyValueStore): SaveSummary[] {
  const readable: ReadableSave[] = [];
  const damaged: DamagedSave[] = [];
  for (const slotId of SLOT_IDS) {
    const read = readRecord(store, slotId);
    if (read.ok) {
      const { createdAt, label, preview } = read.record;
      readable.push({ slotId, damaged: false, createdAt, label, preview });
    } else if (read.error !== 'empty-slot') {
      damaged.push({ slotId, damaged: true, error: read.error });
    }
  }
  readable.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return [...readable, ...damaged];
}

export function loadFromSlot(
  store: KeyValueStore,
  slotId: SlotId,
  content: SimContent,
  systems: SimSystem[],
): LoadOutcome {
  if (!isSlotId(slotId)) return fail('invalid-slot', String(slotId));
  const read = readRecord(store, slotId);
  if (!read.ok) return read;
  return loadRecord(read.record, content, systems);
}

export function deleteSlot(store: KeyValueStore, slotId: SlotId): DeleteOutcome {
  if (!isSlotId(slotId)) return fail('invalid-slot', String(slotId));
  try {
    store.remove(keyFor(slotId));
  } catch (error) {
    return fail('storage', String(error));
  }
  return { ok: true };
}

/** Pretty JSON of the current state, for a file the player keeps. Does not touch storage. */
export function exportSave(engine: Engine): string {
  return JSON.stringify(buildRecord(engine), null, 2);
}

/** Validates and loads a save file. Never writes to storage; the caller decides where it goes. */
export function importSave(text: string, content: SimContent, systems: SimSystem[]): LoadOutcome {
  const parsed = parseRecord(text);
  if (!parsed.ok) return parsed;
  return loadRecord(parsed.record, content, systems);
}
