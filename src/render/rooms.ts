import { bakeRoom, bakeShaft, WALL, WINDOWS } from "./room";
import { bakeCentre, bakeTubeLight, LIGHTS } from "./rooms/centre";

/** An era's hall: its floor and walls, and the light that falls on them. */
export interface RoomLook {
  bake: (cols: number, rows: number, ts: number) => HTMLCanvasElement;
  beam: () => HTMLCanvasElement;
  beams: number[]; // where each beam starts, in tiles from the left
  size: { dx: number; y: number; w: number; h: number };
  /** Strength, colour and sideways drift of beam `i`; `day` runs 0..1 and back. */
  light: (day: number, time: number, i: number, still: boolean) => { alpha: number; tint: number; x: number };
  dark: (day: number) => number; // how much of the hall is in shadow
  ambient: number; // light a running cabinet leaves on the floor
}

export const ROOMS: Record<string, RoomLook> = {
  tube: {
    bake: bakeRoom, beam: bakeShaft, beams: WINDOWS, size: { dx: -8, y: -WALL + 34, w: 210, h: 330 },
    light: (day, time, i, still) => ({ alpha: 0.1 + day * 0.36 + (still ? 0 : Math.sin(time * 0.3 + i) * 0.02), tint: day > 0.5 ? 0xffdca0 : 0x8fb8ff, x: (day - 0.5) * 26 }),
    dark: (day) => 0.34 - day * 0.26, ambient: 0xffb060,
  },
  mainframe: {
    bake: bakeCentre, beam: bakeTubeLight, beams: LIGHTS, size: { dx: 0, y: 26, w: 150, h: 620 },
    // fluorescent light does not know what time it is; one tube never quite starts
    light: (_, time, i, still) => ({ alpha: 0.2 + (!still && i === 2 && Math.sin(time * 0.7) > 0.93 && Math.sin(time * 61) > 0 ? -0.13 : 0), tint: 0xdcf2ff, x: 0 }),
    dark: (day) => 0.12 - day * 0.06, ambient: 0x9fdcff,
  },
};
