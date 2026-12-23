import { ERAS, MODULE_MAP } from "../sim/content";
import type { ArtAnchors, Look } from "./look";
import { canvasPen, drawMotion, STILL } from "./mechanism";
import { DATACENTRE_LOOK } from "./looks/datacentre";
import { MAINFRAME_LOOK } from "./looks/mainframe";
import { PERSONAL_LOOK } from "./looks/personal";
import { QUANTUM_LOOK } from "./looks/quantum";
import { TRAINING_LOOK } from "./looks/training";
import { TUBE_LOOK } from "./looks/tube";
import { BAKE, canvas, lin, PAD, rad, recess, TAU, TILE } from "./paint";

// Module artwork painted once per definition onto a high-resolution canvas, then reused as a sprite.
// The unlit cabinet and its glow are separate layers so tubes can warm up, flicker and light the room.

const LOOKS: Record<string, Look> = { tube: TUBE_LOOK, mainframe: MAINFRAME_LOOK, personal: PERSONAL_LOOK, datacentre: DATACENTRE_LOOK, training: TRAINING_LOOK, quantum: QUANTUM_LOOK };
export const LOOK_OF: Record<string, Look> = Object.fromEntries(ERAS.flatMap((e) => e.modules.map((m) => [m.id, LOOKS[e.id]])));

export interface BakedModule { body: HTMLCanvasElement; lit: HTMLCanvasElement[]; anchors: ArtAnchors }

const cache = new Map<string, BakedModule>();

export function bakeModule(defId: string): BakedModule {
  const hit = cache.get(defId);
  if (hit) return hit;
  const def = MODULE_MAP[defId], look = LOOK_OF[defId], W = def.w * TILE, H = def.h * TILE;
  const [body, g] = canvas(W, H, BAKE, PAD);
  const lits = [0, 1, 2].map(() => canvas(W, H, BAKE, PAD));
  const a: ArtAnchors = { lamps: [], fans: [], dials: [], crt: null, mercury: [], cards: null, meters: [], cores: [], drums: [], flow: null, reels: [], platter: null, hex: null, paper: null, guard: null, waves: [], pulses: [], glass: [], traces: [], lattices: [], matches: null, pistons: [], mist: [] };
  let bulbs = 0;
  look.cabinet(g, W, H, def);
  const bank = (x: number, y: number, bw: number, bh: number, cols: number, rows: number) => {
    recess(g, x, y, bw, bh);
    const cw = bw / cols, ch = bh / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const tw = Math.min(cw * 0.72, ch * 0.46), th = ch * 0.88, tx = x + (c + 0.5) * cw - tw / 2, ty = y + (r + 0.5) * ch - th / 2;
      look.bulb[0](g, tx, ty, tw, th);
      look.bulb[1](lits[(bulbs++ * 2) % 3][1], tx, ty, tw, th);
    }
  };
  look.parts[defId]({ g, W, H, x0: 8, y0: 8, w: W - 16, h: H - 16, a, bank });
  const out = { body, lit: bulbs ? lits.map((l) => l[0]) : [], anchors: a };
  cache.set(defId, out);
  return out;
}

/** Fan rotor, spun as its own sprite. Radius 50 texture pixels. */
export function bakeRotor(): HTMLCanvasElement {
  const [c, g] = canvas(100, 100, 1, 0);
  g.translate(50, 50);
  for (let b = 0; b < 5; b++) {
    g.rotate(TAU / 5);
    g.fillStyle = lin(g, 0, -12, 46, 14, [0, "#e4f2fa"], [0.5, "#7f98a6"], [1, "#35454f"]);
    g.beginPath(); g.moveTo(7, -4); g.quadraticCurveTo(26, -20, 46, -10); g.quadraticCurveTo(48, 6, 40, 12); g.quadraticCurveTo(22, 4, 7, 5); g.fill();
  }
  g.fillStyle = rad(g, -3, -3, 14, [0, "#ffe9b8"], [0.6, "#b98a48"], [1, "#4a3418"]); g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill();
  return c;
}

const pictures = new Map<string, HTMLCanvasElement>();

/** Finished picture of a module, running: cabinet, glow, rotors, hands and screen. Includes the PAD margin. */
export function modulePicture(defId: string): HTMLCanvasElement {
  const hit = pictures.get(defId);
  if (hit) return hit;
  const b = bakeModule(defId), n = b.anchors;
  const c = document.createElement("canvas"); c.width = b.body.width; c.height = b.body.height;
  const g = c.getContext("2d")!;
  g.drawImage(b.body, 0, 0);
  g.globalCompositeOperation = "lighter";
  for (const l of b.lit) g.drawImage(l, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.scale(BAKE, BAKE); g.translate(PAD, PAD);
  if (n.fans.length) { const rotor = bakeRotor(); for (const f of n.fans) g.drawImage(rotor, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
  g.strokeStyle = "#a8321e"; g.lineWidth = 1.4; g.lineCap = "round";
  n.dials.forEach((d, i) => { g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x + Math.cos(i * 2 - 0.8) * d.r, d.y + Math.sin(i * 2 - 0.8) * d.r); g.stroke(); });
  if (n.crt) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const dx = (x - 3.5) * n.crt.r * 0.17, dy = (y - 3.5) * n.crt.r * 0.17; if (Math.hypot(dx, dy) < n.crt.r * 0.84 && (x * 5 + y * 3) % 4) { g.fillStyle = "#8dffb8"; g.beginPath(); g.arc(n.crt.x + dx, n.crt.y + dy, 0.9, 0, TAU); g.fill(); } }
  drawMotion(canvasPen(g), n, STILL);
  pictures.set(defId, c);
  return c;
}

/** Catalogue and inspector image, trimmed to the cabinet. */
export function moduleThumb(defId: string): string {
  const c = modulePicture(defId), m = (PAD - 3) * BAKE, out = document.createElement("canvas");
  out.width = c.width - m * 2; out.height = c.height - m * 2;
  out.getContext("2d")!.drawImage(c, -m, -m);
  return out.toDataURL();
}
