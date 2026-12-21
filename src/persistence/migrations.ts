/** Save record version this build writes. Bump it together with a matching entry in MIGRATIONS. */
export const CURRENT_SAVE_VERSION = 1;

/** A save record as plain JSON, before its shape is checked. */
export type RawRecord = Record<string, unknown>;

/** Turns a version-N record into a version-(N+1) record. Works on the copy it is given. */
export type Migration = (record: RawRecord) => RawRecord;

/** Keyed by the version a migration starts from: `{ 1: upgradeV1toV2 }` upgrades saveVersion 1 to 2. */
export type MigrationRegistry = Readonly<Record<number, Migration>>;

/** Empty until the first save-format change. */
export const MIGRATIONS: MigrationRegistry = {};

export interface MigrationFailure {
  ok: false;
  error: 'corrupt' | 'unsupported-version';
  detail: string;
}

export type MigrationResult = { ok: true; record: RawRecord } | MigrationFailure;

/**
 * Brings a record up to `currentVersion`, one step at a time, on a copy of the input.
 * The runner stamps `saveVersion` after each step, so a migration only reshapes the data.
 */
export function migrateRecord(
  record: RawRecord,
  currentVersion: number = CURRENT_SAVE_VERSION,
  registry: MigrationRegistry = MIGRATIONS,
): MigrationResult {
  const from = record.saveVersion;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 1) {
    return { ok: false, error: 'corrupt', detail: `invalid saveVersion: ${String(from)}` };
  }
  if (from > currentVersion) {
    return {
      ok: false,
      error: 'unsupported-version',
      detail: `save version ${from} is newer than this build supports (${currentVersion})`,
    };
  }

  let current: RawRecord = structuredClone(record);
  for (let version = from; version < currentVersion; version++) {
    const step = registry[version];
    if (!step) {
      return { ok: false, error: 'unsupported-version', detail: `no migration from save version ${version}` };
    }
    try {
      current = { ...step(current), saveVersion: version + 1 };
    } catch (error) {
      return {
        ok: false,
        error: 'corrupt',
        detail: `migration ${version} -> ${version + 1} failed: ${String(error)}`,
      };
    }
  }
  return { ok: true, record: current };
}
