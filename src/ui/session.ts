import { useSyncExternalStore } from 'react';
import { loadContent } from '../content';
import { autosave, AUTOSAVE_SLOTS, exportSave, importSave, keepCopy, listSaves, loadFromSlot } from '../persistence/saves';
import type { SaveError } from '../persistence/saves';
import type { KeyValueStore } from '../persistence/store';
import { createFullGame, createFullGameSystems } from '../sim';
import type { Command, CommandResult, Engine } from '../sim';

const AUTOSAVE_MS = 60_000;
/** React re-renders at most this often while the game runs. */
const PUBLISH_MS = 100;

/** `new-game`: the save could not be loaded. `skipped`: a damaged save was passed over for a readable one. */
export type LoadNotice = 'new-game' | 'skipped';

export type Session = ReturnType<typeof createSession>;

/** The running game: loads the newest autosave (or starts a game), drives it and saves it. */
export function createSession(store: KeyValueStore) {
  const content = loadContent();

  function restore(): { engine?: Engine; notice?: LoadNotice } {
    const autosaves = listSaves(store).filter(({ slotId }) => (AUTOSAVE_SLOTS as readonly string[]).includes(slotId));
    const damaged = autosaves.filter((save) => save.damaged).map(({ slotId }) => slotId);
    const newest = autosaves.find((save) => !save.damaged);
    let engine: Engine | undefined;
    if (newest) {
      const outcome = loadFromSlot(store, newest.slotId, content, createFullGameSystems(content));
      if (outcome.ok) engine = outcome.engine;
      else damaged.push(newest.slotId);
    }
    // Autosave rotation will overwrite these slots, so keep what was in them.
    for (const slotId of damaged) keepCopy(store, slotId);
    return { engine, notice: damaged.length === 0 ? undefined : engine ? 'skipped' : 'new-game' };
  }

  const restored = restore();
  let engine = restored.engine ?? createFullGame(Date.now(), content);
  let version = 0;
  let publishedTick = engine.getState().tick;
  const listeners = new Set<() => void>();

  // The engine mutates its state in place, so React watches this number instead.
  function publish(): void {
    publishedTick = engine.getState().tick;
    version += 1;
    for (const listener of listeners) listener();
  }

  function replace(next: Engine): void {
    engine = next;
    publish();
  }

  return {
    content,
    loadNotice: restored.notice,
    getState: () => engine.getState(),
    getVersion: () => version,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(cmd: Command): CommandResult {
      const result = engine.dispatch(cmd);
      if (result.ok) publish();
      return result;
    },
    newGame(seed: number): void {
      replace(createFullGame(seed, content));
    },
    exportGame: (): string => exportSave(engine),
    /** Returns why the file was refused, or undefined when it was loaded. */
    importGame(text: string): SaveError | undefined {
      const outcome = importSave(text, content, createFullGameSystems(content));
      if (!outcome.ok) return outcome.error;
      replace(outcome.engine);
    },
    /** Runs the game loop until the returned function is called. */
    start(): () => void {
      let last: number | undefined;
      let sinceSave = 0;
      let publishedAt = 0;
      let frame = requestAnimationFrame(function loop(now) {
        frame = requestAnimationFrame(loop);
        const elapsed = last === undefined ? 0 : now - last;
        last = now;
        // The engine clamps long pauses itself (MAX_BACKLOG_TICKS).
        engine.advance(elapsed);
        if (engine.getState().tick !== publishedTick && now - publishedAt >= PUBLISH_MS) {
          publishedAt = now;
          publish();
        }
        sinceSave += elapsed;
        if (sinceSave >= AUTOSAVE_MS) {
          sinceSave = 0;
          autosave(store, engine);
        }
      });
      const saveWhenHidden = () => {
        if (document.visibilityState === 'hidden') autosave(store, engine);
      };
      document.addEventListener('visibilitychange', saveWhenHidden);
      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener('visibilitychange', saveWhenHidden);
      };
    },
  };
}

/** The live game state and the command dispatcher; re-renders the component when the game changes. */
export function useGame(session: Session) {
  useSyncExternalStore(session.subscribe, session.getVersion);
  return { state: session.getState(), dispatch: session.dispatch };
}
