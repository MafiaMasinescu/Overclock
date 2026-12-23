import { bakeRoom, bakeShaft, WALL, WINDOWS } from "./room";
import { bakeBench, bakeLampPool, SPOTS } from "./rooms/bench";
import { bakeCampus, bakeDaylight, GAPS } from "./rooms/campus";
import { bakeCavern, bakePanel, PANELS } from "./rooms/cavern";
import { bakeHall, bakeStrip, STRIPS } from "./rooms/hall";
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
    light: (_, time, i, still) => ({ alpha: 0.42 + (!still && i === 2 && Math.sin(time * 0.7) > 0.93 && Math.sin(time * 61) > 0 ? -0.3 : 0), tint: 0xdcf2ff, x: 0 }),
    dark: (day) => 0.12 - day * 0.06, ambient: 0x9fdcff,
  },
  personal: {
    bake: bakeBench, beam: bakeLampPool, beams: SPOTS, size: { dx: -20, y: 40, w: 470, h: 520 },
    // the lamps never move; the bulb of the middle one is getting old
    light: (_, time, i, still) => ({ alpha: 0.66 + (!still && i === 1 && Math.sin(time * 0.43) > 0.96 && Math.sin(time * 47) > 0.2 ? -0.16 : 0), tint: 0xffe2ae, x: 0 }),
    dark: () => 0.16, ambient: 0x9dffb0,
  },
  datacentre: {
    bake: bakeHall, beam: bakeStrip, beams: STRIPS, size: { dx: 0, y: 20, w: 190, h: 640 },
    light: (_, time, i, still) => ({ alpha: 0.34 + (still ? 0 : Math.sin(time * 0.5 + i * 2) * 0.03), tint: 0x5aa4ff, x: 0 }),
    dark: () => 0.1, ambient: 0x5aa4ff,
  },
  training: {
    bake: bakeCampus, beam: bakeDaylight, beams: GAPS, size: { dx: 0, y: 10, w: 230, h: 690 },
    // daylight, with clouds somewhere above the ducts
    light: (day, time, i, still) => ({ alpha: 0.2 + day * 0.16 + (still ? 0 : Math.sin(time * 0.17 + i * 1.3) * 0.05), tint: 0xeafffa, x: (day - 0.5) * 18 }),
    dark: (day) => 0.16 - day * 0.08, ambient: 0x7fffe8,
  },
  quantum: {
    bake: bakeCavern, beam: bakePanel, beams: PANELS, size: { dx: -20, y: -10, w: 290, h: 730 },
    // no day down here; the panels breathe so that people do not lose their sense of time
    light: (_, time, i, still) => ({ alpha: 0.26 + (still ? 0 : Math.sin(time * 0.22 + i * 0.5) * 0.04), tint: 0xc9b8ff, x: 0 }),
    dark: () => 0.08, ambient: 0xa88cff,
  },
};
