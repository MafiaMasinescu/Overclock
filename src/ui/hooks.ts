import { createContext, useContext, useSyncExternalStore } from "react";
import type { GameClient } from "../app/client";
import type { GridView } from "../render/GridView";

export const ClientCtx = createContext<GameClient>(null!);
export const ViewCtx = createContext<{ view: GridView | null; thumbs: Record<string, string> }>({ view: null, thumbs: {} });

/** Subscribes the component to the client store (re-renders at the snapshot cadence). */
export function useClient(): GameClient {
  const c = useContext(ClientCtx);
  useSyncExternalStore(c.subscribe, c.getVersion);
  return c;
}

export function useThumbs() { return useContext(ViewCtx).thumbs; }
