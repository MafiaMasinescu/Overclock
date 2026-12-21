import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, SIM_VERSION } from '../sim';
import type { Engine, SimSystem } from '../sim';
import { testContent } from '../sim/testkit';
import { CURRENT_SAVE_VERSION } from './migrations';
import { autosave, deleteSlot, exportSave, importSave, listSaves, loadFromSlot, saveToSlot, SLOT_IDS } from './saves';
import type { LoadOutcome, ReadableSave, SlotId } from './saves';
import { createMemoryStore } from './store';
import type { KeyValueStore } from './store';

const counter: SimSystem = {
  id: 'counter',
  step(state) {
    const s = (state.systems.counter ??= { n: 0 }) as { n: number };
    s.n += 1;
  },
};
const SYSTEMS = [counter];

const keyOf = (slotId: SlotId): string => `overclock.save.${slotId}`;

/** An engine in dev mode with some play in it, so the state is not empty. */
function playedEngine(seed = 1): Engine {
  const engine = createGame(seed, testContent, SYSTEMS);
  engine.dispatch({ type: 'dev/enable' });
  engine.dispatch({ type: 'dev/addResources', cash: 250 });
  engine.advance(5000);
  return engine;
}

function mustLoad(outcome: LoadOutcome): Engine {
  if (!outcome.ok) throw new Error(`load failed: ${outcome.error} ${outcome.detail ?? ''}`);
  return outcome.engine;
}

function dumpStore(store: KeyValueStore): Record<string, string | null> {
  return Object.fromEntries(store.keys().sort().map((key) => [key, store.get(key)]));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('save slots', () => {
  it('round-trips a manual slot to the same snapshot', () => {
    const store = createMemoryStore();
    const engine = playedEngine();
    expect(saveToSlot(store, 'slot-1', engine, 'before the boss')).toEqual({ ok: true, slotId: 'slot-1' });
    expect(mustLoad(loadFromSlot(store, 'slot-1', testContent, SYSTEMS)).snapshot()).toBe(engine.snapshot());
    expect(listSaves(store)[0]).toMatchObject({ label: 'before the boss' });
  });

  it('stores each save under the overclock.save. prefix', () => {
    const store = createMemoryStore();
    saveToSlot(store, 'slot-1', playedEngine());
    expect(store.keys()).toEqual([keyOf('slot-1')]);
  });

  it('rotates autosaves across three slots and overwrites the oldest', () => {
    const store = createMemoryStore();
    const engine = playedEngine();
    const written: string[] = [];
    for (let i = 0; i < 4; i++) {
      engine.advance(1000);
      vi.setSystemTime(Date.UTC(2026, 11, 21, 10, i));
      const result = autosave(store, engine);
      if (!result.ok) throw new Error(result.error);
      written.push(result.slotId);
    }
    expect(written).toEqual(['autosave-1', 'autosave-2', 'autosave-3', 'autosave-1']);
    expect(listSaves(store).map((s) => s.slotId)).toEqual(['autosave-1', 'autosave-3', 'autosave-2']);
    // The fourth save replaced autosave-1, the oldest, so it now holds the current state.
    expect(mustLoad(loadFromSlot(store, 'autosave-1', testContent, SYSTEMS)).snapshot()).toBe(engine.snapshot());
  });

  it('keeps autosave from touching manual slots', () => {
    const store = createMemoryStore();
    saveToSlot(store, 'slot-2', playedEngine(1), 'mine');
    const manual = store.get(keyOf('slot-2'));
    const engine = playedEngine(2);
    for (let i = 1; i <= 5; i++) {
      vi.setSystemTime(Date.UTC(2026, 11, 21, 10, i));
      autosave(store, engine);
    }
    expect(store.get(keyOf('slot-2'))).toBe(manual);
  });

  it('lists saves newest first and skips empty slots', () => {
    const store = createMemoryStore();
    saveToSlot(store, 'slot-1', playedEngine(1), 'old');
    vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 5));
    saveToSlot(store, 'slot-3', playedEngine(2), 'new');
    expect(listSaves(store).map((s) => s.slotId)).toEqual(['slot-3', 'slot-1']);
  });

  it('lists unreadable slots as damaged entries after the readable saves', () => {
    const store = createMemoryStore();
    saveToSlot(store, 'slot-1', playedEngine(1), 'old');
    vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 5));
    saveToSlot(store, 'slot-3', playedEngine(2), 'new');
    store.set(keyOf('autosave-2'), 'garbage');
    store.set(keyOf('autosave-3'), JSON.stringify({ format: 'other-game' }));
    expect(listSaves(store)).toEqual([
      expect.objectContaining({ slotId: 'slot-3', damaged: false, label: 'new' }),
      expect.objectContaining({ slotId: 'slot-1', damaged: false, label: 'old' }),
      { slotId: 'autosave-2', damaged: true, error: 'corrupt' },
      { slotId: 'autosave-3', damaged: true, error: 'wrong-format' },
    ]);
    // Damaged entries carry no preview.
    expect(listSaves(store)[2]).not.toHaveProperty('preview');
  });

  it('deletes one slot and leaves the others', () => {
    const store = createMemoryStore();
    saveToSlot(store, 'slot-1', playedEngine(1));
    saveToSlot(store, 'slot-2', playedEngine(2));
    expect(deleteSlot(store, 'slot-1')).toEqual({ ok: true });
    expect(listSaves(store).map((s) => s.slotId)).toEqual(['slot-2']);
  });

  it('reports loading an empty slot as a typed error', () => {
    expect(loadFromSlot(createMemoryStore(), 'slot-1', testContent, SYSTEMS)).toMatchObject({
      ok: false,
      error: 'empty-slot',
    });
  });

  it('rejects an unknown slot id without writing', () => {
    const store = createMemoryStore();
    expect(saveToSlot(store, 'slot-9' as SlotId, playedEngine())).toMatchObject({ ok: false, error: 'invalid-slot' });
    expect(store.keys()).toEqual([]);
  });
});

describe('storage failures', () => {
  it('reports a full quota as a typed error and keeps the previous save', () => {
    const store = createMemoryStore();
    saveToSlot(store, 'slot-1', playedEngine(1), 'first');
    const before = store.get(keyOf('slot-1'));
    const full: KeyValueStore = {
      ...store,
      set: () => {
        throw new DOMException('storage full', 'QuotaExceededError');
      },
    };
    expect(saveToSlot(full, 'slot-1', playedEngine(2))).toMatchObject({ ok: false, error: 'quota' });
    expect(autosave(full, playedEngine(2))).toMatchObject({ ok: false, error: 'quota' });
    expect(store.get(keyOf('slot-1'))).toBe(before);
  });

  it('reports unreadable storage as a typed error instead of throwing', () => {
    const broken: KeyValueStore = {
      ...createMemoryStore(),
      get: () => {
        throw new Error('access denied');
      },
    };
    expect(listSaves(broken)).toEqual(SLOT_IDS.map((slotId) => ({ slotId, damaged: true, error: 'storage' })));
    expect(loadFromSlot(broken, 'slot-1', testContent, SYSTEMS)).toMatchObject({ ok: false, error: 'storage' });
  });
});

describe('export and import', () => {
  it('exports pretty JSON with wall-clock time only in the record', () => {
    const text = exportSave(playedEngine());
    expect(text).toContain('\n  "format": "overclock-save"');
    const record = JSON.parse(text);
    expect(record).toMatchObject({
      format: 'overclock-save',
      saveVersion: CURRENT_SAVE_VERSION,
      simVersion: SIM_VERSION,
      createdAt: '2026-12-21T10:00:00.000Z',
    });
    expect(record.state).not.toHaveProperty('createdAt');
    expect(JSON.stringify(record.state)).not.toContain('2026-12-21');
  });

  it('imports an export to the same state and writes nothing to storage', () => {
    const store = createMemoryStore();
    saveToSlot(store, 'slot-1', playedEngine(3), 'keep me');
    autosave(store, playedEngine(4));
    const original = playedEngine(5);
    const before = dumpStore(store);
    const imported = mustLoad(importSave(exportSave(original), testContent, SYSTEMS));
    expect(imported.snapshot()).toBe(original.snapshot());
    expect(dumpStore(store)).toEqual(before);
  });

  it('fails cleanly on corrupt JSON', () => {
    for (const text of ['', 'not json', '{"format":', '[1, 2]', 'null']) {
      expect(importSave(text, testContent, SYSTEMS)).toMatchObject({ ok: false, error: 'corrupt' });
    }
  });

  it('fails cleanly on the wrong format', () => {
    const record = JSON.parse(exportSave(playedEngine()));
    expect(importSave(JSON.stringify({ ...record, format: 'other-game' }), testContent, SYSTEMS)).toMatchObject({
      ok: false,
      error: 'wrong-format',
    });
    expect(importSave('{"hello":1}', testContent, SYSTEMS)).toMatchObject({ ok: false, error: 'wrong-format' });
  });

  it('fails cleanly on a future save version', () => {
    const record = JSON.parse(exportSave(playedEngine()));
    const future = JSON.stringify({ ...record, saveVersion: CURRENT_SAVE_VERSION + 1 });
    expect(importSave(future, testContent, SYSTEMS)).toMatchObject({
      ok: false,
      error: 'unsupported-version',
      detail: expect.stringMatching(/newer/),
    });
  });

  it('fails cleanly on a save from another simulation version', () => {
    const record = JSON.parse(exportSave(playedEngine()));
    const otherSim = JSON.stringify({ ...record, simVersion: SIM_VERSION + 1 });
    const otherState = JSON.stringify({ ...record, state: { ...record.state, version: SIM_VERSION + 1 } });
    expect(importSave(otherSim, testContent, SYSTEMS)).toMatchObject({ ok: false, error: 'unsupported-version' });
    expect(importSave(otherState, testContent, SYSTEMS)).toMatchObject({ ok: false, error: 'unsupported-version' });
  });

  it('fails cleanly when the save is malformed or its state will not load', () => {
    const record = JSON.parse(exportSave(playedEngine()));
    const broken = [
      { ...record, state: 'nope' },
      { ...record, state: { ...record.state, calendar: { ...record.state.calendar, eraId: 'missing' } } },
      { ...record, state: { ...record.state, resources: undefined } },
      { ...record, preview: undefined },
      { ...record, createdAt: 'yesterday' },
    ];
    for (const candidate of broken) {
      expect(importSave(JSON.stringify(candidate), testContent, SYSTEMS)).toMatchObject({
        ok: false,
        error: 'corrupt',
      });
    }
  });
});

describe('preview', () => {
  it('shows the dev flag and progress in the preview', () => {
    const store = createMemoryStore();
    const dev = playedEngine(1);
    const plain = createGame(2, testContent, SYSTEMS);
    plain.advance(1000);
    saveToSlot(store, 'slot-1', dev);
    saveToSlot(store, 'slot-2', plain);
    const readable = listSaves(store).filter((s): s is ReadableSave => !s.damaged);
    const previews = Object.fromEntries(readable.map((s) => [s.slotId, s.preview]));
    expect(previews['slot-1']).toEqual({
      year: dev.getState().calendar.year,
      eraId: dev.getState().calendar.eraId,
      cash: 250,
      playtimeSec: dev.getState().simSeconds,
      dev: true,
    });
    expect(previews['slot-2']?.dev).toBe(false);
    expect(JSON.parse(exportSave(dev)).preview.dev).toBe(true);
  });
});
