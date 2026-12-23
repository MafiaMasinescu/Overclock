import type { ModuleDef } from "../sim/types";
import type { G } from "./paint";

export interface ArtAnchors {
  lamps: { x: number; y: number }[];
  fans: { x: number; y: number; r: number }[];
  dials: { x: number; y: number; r: number }[];
  crt: { x: number; y: number; r: number } | null;
  mercury: { x: number; y: number; w: number; h: number }[];
  cards: { x: number; y: number; w: number; h: number } | null;
}

/** What a part's drawing works with: the cabinet's size, the space inside it, and the places the hall animates. */
export interface Kit {
  g: G;
  W: number; H: number;
  x0: number; y0: number; w: number; h: number;
  a: ArtAnchors;
  /** A recess filled with the era's glowing devices, painted dark on the body and lit on the glow layers. */
  bank: (x: number, y: number, w: number, h: number, cols: number, rows: number) => void;
}
type Device = (g: G, x: number, y: number, w: number, h: number) => void;

/** How an era draws its machines. */
export interface Look {
  cabinet: (g: G, W: number, H: number, def: ModuleDef) => void;
  bulb: [dark: Device, lit: Device];
  parts: Record<string, (k: Kit) => void>;
}
