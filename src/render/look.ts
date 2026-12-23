import type { ModuleCategory, ModuleDef } from "../sim/types";
import type { G } from "./paint";

/** Places on a cabinet that move: the hall draws them every frame on top of the painted body. */
export interface ArtAnchors {
  lamps: { x: number; y: number }[];
  fans: { x: number; y: number; r: number }[];
  dials: { x: number; y: number; r: number }[];
  crt: { x: number; y: number; r: number } | null;
  mercury: { x: number; y: number; w: number; h: number }[];
  cards: { x: number; y: number; w: number; h: number } | null;
  meters: { x: number; y: number; r: number }[]; // panel meters: the needle hangs below the scale
  cores: { x: number; y: number; dx: number; dy: number; cols: number; rows: number }[];
  drums: { x: number; y: number; w: number; h: number }[];
  flow: { x: number; y: number; w: number; h: number } | null;
  reels: { x: number; y: number; r: number }[];
  platter: { x: number; y: number; r: number; bright?: boolean } | null;
  hex: { x: number; y: number; w: number; h: number } | null; // two red digits
  paper: { x: number; y: number; w: number; h: number } | null;
  guard: { x: number; y: number; r: number } | null; // bars in front of a rotor
  traces: { x: number; y: number; w: number; h: number; kind: number }[]; // a small oscilloscope
  lattices: { x: number; y: number; w: number; h: number; cols: number; rows: number }[]; // qubits and the checks between them
  matches: [number, number][] | null; // points that light up in pairs
  pistons: { x: number; y: number; w: number; h: number }[];
  mist: { x: number; y: number; r: number }[]; // cold air turning over a cryostat
  waves: { x: number; y: number; s: number; n: number }[]; // a mesh of cells that numbers march across
  pulses: { pts: number[]; color: number }[]; // light in a waveguide
  glass: { x: number; y: number; w: number; h: number; hot?: boolean }[]; // a window into a coolant pipe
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
  glow: number; // light a running processor throws on the floor
  lamp: Record<ModuleCategory, number>; // tint of the small indicators
  parts: Record<string, (k: Kit) => void>;
}
