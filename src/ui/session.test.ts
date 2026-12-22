import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listSaves } from '../persistence/saves';
import { createMemoryStore } from '../persistence/store';
import { createSession } from './session';

const frames = new Map<number, (now: number) => void>();
let nextFrame = 0;
const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });

function frame(now: number): void {
  const due = [...frames.values()];
  frames.clear();
  for (const run of due) run(now);
}

function hidePage(): void {
  page.visibilityState = 'hidden';
  page.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  frames.clear();
  page.visibilityState = 'visible';
  vi.stubGlobal('document', page);
  vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => {
    frames.set(++nextFrame, run);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});

afterEach(() => vi.unstubAllGlobals());

describe('session', () => {
  it('runs one loop, publishes at most 10 times a second, autosaves each minute and resumes the save', () => {
    const store = createMemoryStore();
    const session = createSession(store);
    session.start()();
    const stop = session.start();
    expect(frames.size).toBe(1);

    session.dispatch({ type: 'dev/enable' });
    session.dispatch({ type: 'dev/setSpeed', speed: 100 });
    const listener = vi.fn();
    session.subscribe(listener);
    for (let now = 0; now <= 1000; now += 16) frame(now);
    expect(listener.mock.calls.length).toBeGreaterThan(5);
    expect(listener.mock.calls.length).toBeLessThanOrEqual(10);

    expect(listSaves(store)).toEqual([]);
    frame(61_000);
    expect(listSaves(store)).toHaveLength(1);
    stop();

    const resumed = createSession(store);
    expect(resumed.loadNotice).toBeUndefined();
    expect(resumed.getState().tick).toBe(session.getState().tick);
  });

  it('starts a new game when the newest autosave cannot be loaded, says so and keeps a copy', () => {
    const store = createMemoryStore();
    const first = createSession(store);
    first.start();
    hidePage();
    const record = JSON.parse(store.get('overclock.save.autosave-1')!) as { simVersion: number };
    const unloadable = JSON.stringify({ ...record, simVersion: record.simVersion + 1 });
    store.set('overclock.save.autosave-1', unloadable);

    const session = createSession(store);
    expect(session.loadNotice).toBe('new-game');
    expect(session.getState().tick).toBe(0);
    session.start();
    for (let i = 0; i < 3; i++) hidePage();
    expect(store.get('overclock.damaged.autosave-1')).toBe(unloadable);
  });

  it('skips a damaged autosave for a readable one and keeps a copy of the damaged one', () => {
    const store = createMemoryStore();
    createSession(store).start();
    hidePage();
    store.set('overclock.save.autosave-2', '{cut off');

    const session = createSession(store);
    expect(session.loadNotice).toBe('skipped');
    expect(store.get('overclock.damaged.autosave-2')).toBe('{cut off');
  });
});
