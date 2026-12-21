import { describe, expect, it } from 'vitest';
import { CURRENT_SAVE_VERSION, migrateRecord } from './migrations';
import type { MigrationRegistry, RawRecord } from './migrations';

describe('migrateRecord', () => {
  it('applies the chain in order', () => {
    const registry: MigrationRegistry = {
      1: (record) => ({ ...record, addedInV2: 'a' }),
      2: (record) => ({ ...record, addedInV3: 'b' }),
    };
    expect(migrateRecord({ saveVersion: 1, value: 'x' }, 3, registry)).toEqual({
      ok: true,
      record: { saveVersion: 3, value: 'x', addedInV2: 'a', addedInV3: 'b' },
    });
  });

  it('works on a copy and leaves the input untouched', () => {
    const registry: MigrationRegistry = {
      1: (record) => {
        record.value = 'changed';
        return record;
      },
    };
    const input: RawRecord = { saveVersion: 1, value: 'original' };
    const result = migrateRecord(input, 2, registry);
    expect(result).toEqual({ ok: true, record: { saveVersion: 2, value: 'changed' } });
    expect(input).toEqual({ saveVersion: 1, value: 'original' });
  });

  it('runs a no-op example migration (test only)', () => {
    const noop: MigrationRegistry = { 1: (record) => record };
    expect(migrateRecord({ saveVersion: 1, value: 'kept' }, 2, noop)).toEqual({
      ok: true,
      record: { saveVersion: 2, value: 'kept' },
    });
  });

  it('leaves a current-version record unchanged', () => {
    expect(migrateRecord({ saveVersion: CURRENT_SAVE_VERSION, x: 1 })).toEqual({
      ok: true,
      record: { saveVersion: CURRENT_SAVE_VERSION, x: 1 },
    });
  });

  it('rejects a future save version with a clear message', () => {
    expect(migrateRecord({ saveVersion: CURRENT_SAVE_VERSION + 1 })).toMatchObject({
      ok: false,
      error: 'unsupported-version',
      detail: expect.stringMatching(/newer/),
    });
  });

  it('rejects a version with no migration path', () => {
    expect(migrateRecord({ saveVersion: 1 }, 3, { 2: (record) => record })).toMatchObject({
      ok: false,
      error: 'unsupported-version',
    });
  });

  it('treats invalid versions and throwing migrations as corrupt', () => {
    for (const saveVersion of [0, -1, 1.5, 'one', undefined]) {
      expect(migrateRecord({ saveVersion })).toMatchObject({ ok: false, error: 'corrupt' });
    }
    const throwing: MigrationRegistry = {
      1: () => {
        throw new Error('boom');
      },
    };
    expect(migrateRecord({ saveVersion: 1 }, 2, throwing)).toMatchObject({ ok: false, error: 'corrupt' });
  });
});
