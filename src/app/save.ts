import { CONTENT_VERSION } from "../sim/content";
import { newGameState, SAVE_VERSION } from "../sim/sim";
import type { GameState } from "../sim/types";

export const SCHEMA_VERSION = 2;
const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

export interface SavePayload {
  schemaVersion: number;
  saveVersion: number;
  contentVersion: string;
  createdAtIso: string;
  savedAtIso: string;
  slotId: string;
  gameState: GameState;
  localStats: { playSeconds: number };
}

export interface SaveEnvelope {
  format: "overclock-save";
  compression: "none";
  checksumAlgorithm: "sha-256";
  checksum: string;
  payload: string;
}

export interface SlotMeta { slotId: string; savedAtIso: string; year: number; tick: number; company: string; cash: number }

async function sha256(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  if (globalThis.crypto?.subtle) {
    const d = await crypto.subtle.digest("SHA-256", buf);
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // fallback (insecure contexts): FNV-style digest, still detects accidental corruption
  let h = 2166136261;
  for (const b of buf) { h ^= b; h = Math.imul(h, 16777619) >>> 0; }
  return "fnv-" + h.toString(16);
}

/** Canonical JSON: sorted keys so the checksum is stable. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canonical(o[k])).join(",") + "}";
}

export async function encodeSave(state: GameState, slotId: string, createdAtIso: string, playSeconds: number): Promise<SaveEnvelope> {
  const payload: SavePayload = {
    schemaVersion: SCHEMA_VERSION, saveVersion: SAVE_VERSION, contentVersion: CONTENT_VERSION,
    createdAtIso, savedAtIso: new Date().toISOString(), slotId, gameState: state, localStats: { playSeconds },
  };
  const text = canonical(payload);
  return { format: "overclock-save", compression: "none", checksumAlgorithm: "sha-256", checksum: await sha256(text), payload: text };
}

/** Fills keys missing from older saves with defaults from a fresh state (copy-only, never mutates input). */
function fillDefaults<T>(value: unknown, def: T): T {
  if (Array.isArray(def)) return (Array.isArray(value) ? value : def) as T;
  if (def && typeof def === "object") {
    const out: Record<string, unknown> = {};
    const v = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
    for (const k of Object.keys(def as object)) out[k] = fillDefaults(v[k], (def as Record<string, unknown>)[k]);
    for (const k of Object.keys(v)) if (!(k in out)) out[k] = v[k];
    return out as T;
  }
  return (value === undefined || (typeof value !== typeof def && def !== null) ? def : value) as T;
}

type Migration = (p: Record<string, unknown>) => Record<string, unknown>;

const migrations: Record<number, Migration> = {
  // schema 0 (pre-release) lacked task weights and local stats
  0: (p) => {
    const gs = structuredClone(p.gameState) as Record<string, any>;
    for (const t of gs?.tasks?.instances ?? []) if (typeof t.weight !== "number") t.weight = 1;
    return { ...p, schemaVersion: 1, gameState: gs, localStats: p.localStats ?? { playSeconds: 0 } };
  },
  // schema 1 had another opening, whose two steps were the first ones of the tutorial
  1: (p) => {
    const gs = structuredClone(p.gameState) as Record<string, any>;
    if (typeof gs?.tutorial?.step === "number") gs.tutorial.step = Math.max(0, gs.tutorial.step - 2);
    if (gs) gs.prologue = gs.prologue?.phase === "done" ? { phase: "done" } : undefined;
    return { ...p, schemaVersion: 2, gameState: gs };
  },
};

export interface DecodeResult { payload: SavePayload; migrated: boolean; fromVersion: number }

export async function decodeSave(raw: string): Promise<DecodeResult> {
  if (raw.length > MAX_IMPORT_BYTES) throw new Error("file too large");
  let env: SaveEnvelope;
  try { env = JSON.parse(raw); } catch { throw new Error("not JSON"); }
  if (!env || env.format !== "overclock-save" || typeof env.payload !== "string") throw new Error("not an OVERCLOCK save");
  const sum = await sha256(env.payload);
  if (sum !== env.checksum) throw new Error("checksum mismatch (file corrupted)");
  let p: Record<string, unknown>;
  try { p = JSON.parse(env.payload); } catch { throw new Error("payload unreadable"); }
  const from = typeof p.schemaVersion === "number" ? p.schemaVersion : 0;
  if (from > SCHEMA_VERSION) throw new Error("save from a newer version");
  let migrated = false;
  for (let v = from; v < SCHEMA_VERSION; v++) {
    const m = migrations[v];
    if (!m) throw new Error("no migration from v" + v);
    p = m(p);
    migrated = true;
  }
  const gs = p.gameState as GameState | undefined;
  if (!gs || typeof gs !== "object" || typeof gs.tick !== "number" || !gs.facility || !gs.economy) throw new Error("state missing");
  if (!Number.isFinite(gs.economy.cash) || gs.tick < 0) throw new Error("state invalid");
  const filled = fillDefaults(gs, newGameState(gs.seed, gs.companyName));
  return { payload: { ...(p as unknown as SavePayload), gameState: filled }, migrated, fromVersion: from };
}

// ---------- localStorage repository ----------

const KEY = (slot: string) => "overclock.save." + slot;
export const AUTOSAVE_SLOTS = ["auto-0", "auto-1", "auto-2"];

export function writeSlot(slot: string, env: SaveEnvelope) {
  try { localStorage.setItem(KEY(slot), JSON.stringify(env)); return true; } catch { return false; }
}

export function readSlot(slot: string): string | null {
  try { return localStorage.getItem(KEY(slot)); } catch { return null; }
}

export function slotMeta(slot: string): SlotMeta | null {
  const raw = readSlot(slot);
  if (!raw) return null;
  try {
    const env = JSON.parse(raw) as SaveEnvelope;
    const p = JSON.parse(env.payload) as SavePayload;
    return { slotId: slot, savedAtIso: p.savedAtIso, year: p.gameState.campaign.year, tick: p.gameState.tick, company: p.gameState.companyName, cash: p.gameState.economy.cash };
  } catch { return null; }
}

/** Newest autosave first. */
export function latestAutosave(): string | null {
  const metas = AUTOSAVE_SLOTS.map(slotMeta).filter((m): m is SlotMeta => !!m).sort((a, b) => (a.savedAtIso < b.savedAtIso ? 1 : -1));
  return metas[0]?.slotId ?? null;
}

export function nextAutosaveSlot(): string {
  const metas = AUTOSAVE_SLOTS.map((s) => ({ s, m: slotMeta(s) }));
  const empty = metas.find((x) => !x.m);
  if (empty) return empty.s;
  return metas.sort((a, b) => (a.m!.savedAtIso < b.m!.savedAtIso ? -1 : 1))[0].s;
}
