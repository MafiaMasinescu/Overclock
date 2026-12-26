import type { EraId } from "../sim/types";
import { noise } from "./paint";

// The two floors of the facility: the 1946 machine room, and the cyanotype sheet it turns into in Design Mode.

export const WALL = 58; // visible height of the back wall
export const EDGE = 26; // side and front walls
export const ROOM_SCALE = 1.5;

type G = CanvasRenderingContext2D;

function sheet(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement("canvas");
  c.width = (w + EDGE * 2) * ROOM_SCALE; c.height = (h + WALL + EDGE) * ROOM_SCALE;
  const g = c.getContext("2d")!;
  g.scale(ROOM_SCALE, ROOM_SCALE); g.translate(EDGE, WALL);
  return [c, g];
}

/** x positions (tile units) of the back-wall windows; the renderer hangs light shafts from them. */
export const WINDOWS = [3.2, 8.7, 14.2, 19.7];

interface Paint { side: string; rim: string; front: string; floor: [number[], number[]]; speck: string; line: string; edge: string; wall: [number, string][]; rail: string; frame: string; bar: string; sill: string; pipe: string; signs: [string, string, string, string][] }
const PAINT: Record<EraId, Paint> = {
  tube: { side: "#0a0806", rim: "#2b2118", front: "#241b13", floor: [[51, 42, 31], [43, 35, 26]], speck: "rgba(255,225,170,0.035)", line: "rgba(255,230,180,0.05)", edge: "rgba(226,170,40,0.30)",
    wall: [[0, "#16130f"], [0.45, "#3d372b"], [0.62, "#4a4334"], [0.63, "#27332a"], [1, "#18211b"]], rail: "#6d5a3a", frame: "#5e4a2c", bar: "#4a3a22", sill: "#7d6540", pipe: "#5b3a24", signs: [["#d8c79c", "#7a2416", "CHECK", "TWICE"], ["#23405a", "#ecdcb0", "KEEP IT", "COOL"]] },
  // new linoleum, mint walls and white window frames
  transistor: { side: "#070b0a", rim: "#24332f", front: "#1b2825", floor: [[50, 64, 59], [37, 49, 46]], speck: "rgba(225,250,240,0.04)", line: "rgba(230,250,240,0.07)", edge: "rgba(236,226,196,0.34)",
    wall: [[0, "#1c2b27"], [0.4, "#59786d"], [0.62, "#6b8d80"], [0.63, "#d9cfb2"], [0.68, "#a89f84"], [1, "#6e6955"]], rail: "#e6ddc2", frame: "#d5dcd2", bar: "#aab5ac", sill: "#e9efe6", pipe: "#8d9a94", signs: [["#e8dcb8", "#b0402c", "DO NOT", "FOLD"], ["#c4553c", "#f7ecd0", "KEEP IT", "COOL"]] },
};

export function bakeRoom(cols: number, rows: number, ts: number, era: EraId = "tube"): HTMLCanvasElement {
  const P = PAINT[era];
  const w = cols * ts, h = rows * ts;
  const [c, g] = sheet(w, h);
  const n = noise(1946);
  // side and front walls
  g.fillStyle = P.side; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  const rim = g.createLinearGradient(-EDGE, 0, 0, 0); rim.addColorStop(0, P.side); rim.addColorStop(1, P.rim);
  g.fillStyle = rim; g.fillRect(-EDGE, -WALL, EDGE, h + WALL + EDGE);
  const rim2 = g.createLinearGradient(w + EDGE, 0, w, 0); rim2.addColorStop(0, P.side); rim2.addColorStop(1, P.rim);
  g.fillStyle = rim2; g.fillRect(w, -WALL, EDGE, h + WALL + EDGE);
  const rim3 = g.createLinearGradient(0, h, 0, h + EDGE); rim3.addColorStop(0, P.front); rim3.addColorStop(1, P.side);
  g.fillStyle = rim3; g.fillRect(-EDGE, h, w + EDGE * 2, EDGE);
  // linoleum
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const k = n() * 7 - 3.5, dark = (x + y) % 2;
    const b = P.floor[dark];
    g.fillStyle = `rgb(${b[0] + k},${b[1] + k},${b[2] + k})`; g.fillRect(x * ts, y * ts, ts, ts);
    for (let i = 0; i < 16; i++) { g.fillStyle = n() > 0.5 ? P.speck : "rgba(0,0,0,0.10)"; g.fillRect(x * ts + n() * ts, y * ts + n() * ts, 1 + n() * 5, 0.7); }
    g.fillStyle = P.line; g.fillRect(x * ts, y * ts, ts, 0.8); g.fillRect(x * ts, y * ts, 0.8, ts);
    g.fillStyle = "rgba(0,0,0,0.34)"; g.fillRect(x * ts, (y + 1) * ts - 0.9, ts, 0.9); g.fillRect((x + 1) * ts - 0.9, y * ts, 0.9, ts);
  }
  // scuffs and a worn safety line
  g.lineCap = "round";
  for (let i = 0; i < 70; i++) { const x = n() * w, y = n() * h, a = n() * 6.3, l = 10 + n() * 46; g.strokeStyle = `rgba(0,0,0,${0.05 + n() * 0.1})`; g.lineWidth = 0.8 + n() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 8, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.strokeStyle = P.edge; g.lineWidth = 3; if (era === "tube") g.setLineDash([26, 5, 40, 3]); g.strokeRect(9, 9, w - 18, h - 18); g.setLineDash([]);
  // back wall: plaster over green wainscot
  const pl = g.createLinearGradient(0, -WALL, 0, 0); for (const [at, col] of P.wall) pl.addColorStop(at, col);
  g.fillStyle = pl; g.fillRect(-EDGE, -WALL, w + EDGE * 2, WALL);
  g.fillStyle = P.rail; g.fillRect(-EDGE, -WALL * 0.38, w + EDGE * 2, 2); g.fillStyle = "#120e0a"; g.fillRect(-EDGE, -4, w + EDGE * 2, 4);
  for (const wx of WINDOWS) {
    const x = wx * ts, ww = ts * 1.7, y = -WALL + 7, wh = 27;
    g.fillStyle = P.frame; g.fillRect(x - 3, y - 3, ww + 6, wh + 6); g.fillStyle = "#0d1a26"; g.fillRect(x, y, ww, wh);
    g.fillStyle = P.bar; for (let k = 1; k < 4; k++) g.fillRect(x + (ww / 4) * k - 0.8, y, 1.6, wh); g.fillRect(x, y + wh / 2 - 0.8, ww, 1.6);
    g.fillStyle = P.sill; g.fillRect(x - 5, y + wh + 3, ww + 10, 2.4);
  }
  // steam pipe, clock, notice, door
  g.strokeStyle = P.pipe; g.lineWidth = 4; g.beginPath(); g.moveTo(-EDGE, -WALL + 3); g.lineTo(w + EDGE, -WALL + 3); g.stroke(); g.strokeStyle = "rgba(255,190,130,0.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-EDGE, -WALL + 2); g.lineTo(w + EDGE, -WALL + 2); g.stroke();
  const clock = 12.55 * ts; g.fillStyle = "#c9a05a"; g.beginPath(); g.arc(clock, -WALL + 21, 10, 0, 7); g.fill(); g.fillStyle = "#efe4c6"; g.beginPath(); g.arc(clock, -WALL + 21, 8, 0, 7); g.fill(); g.strokeStyle = "#20160c"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(clock, -WALL + 21); g.lineTo(clock, -WALL + 15); g.moveTo(clock, -WALL + 21); g.lineTo(clock + 4.4, -WALL + 23); g.stroke();
  const poster = (x: number, bg: string, fg: string, a: string, b: string) => { g.fillStyle = bg; g.fillRect(x, -WALL + 9, 34, 25); g.fillStyle = fg; g.textAlign = "center"; g.font = "700 7px 'Chakra Petch', sans-serif"; g.fillText(a, x + 17, -WALL + 19); g.fillText(b, x + 17, -WALL + 28); };
  poster(6.35 * ts, ...P.signs[0]); poster(17.4 * ts, ...P.signs[1]);
  const door = 22.4 * ts; g.fillStyle = "#1c120a"; g.fillRect(door - 3, -WALL + 6, 46, WALL - 6); g.fillStyle = "#4a3019"; g.fillRect(door, -WALL + 9, 40, WALL - 10); g.fillStyle = "#2e1d0f"; g.fillRect(door + 5, -WALL + 30, 30, 20); g.fillStyle = "rgba(255,214,140,0.55)"; g.fillRect(door + 6, -WALL + 13, 28, 12); g.fillStyle = "#e0b86a"; g.beginPath(); g.arc(door + 35, -WALL + 34, 1.8, 0, 7); g.fill();
  // contact shadow under the wall, corner falloff
  const sh = g.createLinearGradient(0, 0, 0, ts * 1.2); sh.addColorStop(0, "rgba(0,0,0,0.65)"); sh.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = sh; g.fillRect(0, 0, w, ts * 1.2);
  const v = g.createRadialGradient(w / 2, h * 0.45, h * 0.25, w / 2, h * 0.45, w * 0.62); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.62)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return c;
}

export function bakeBlueprint(cols: number, rows: number, ts: number, title: string): HTMLCanvasElement {
  const w = cols * ts, h = rows * ts;
  const [c, g] = sheet(w, h);
  const n = noise(1947);
  const bg = g.createLinearGradient(0, -WALL, w, h); bg.addColorStop(0, "#134a78"); bg.addColorStop(0.5, "#0f3d66"); bg.addColorStop(1, "#0b3154");
  g.fillStyle = bg; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  for (let i = 0; i < 2600; i++) { g.fillStyle = n() > 0.5 ? "rgba(255,255,255,0.028)" : "rgba(0,10,30,0.07)"; g.fillRect(-EDGE + n() * (w + EDGE * 2), -WALL + n() * (h + WALL + EDGE), 1 + n() * 8, 1 + n() * 1.5); }
  for (const fx of [w * 0.33, w * 0.67]) { const f = g.createLinearGradient(fx - 14, 0, fx + 14, 0); f.addColorStop(0, "rgba(255,255,255,0)"); f.addColorStop(0.49, "rgba(255,255,255,0.05)"); f.addColorStop(0.51, "rgba(0,0,0,0.12)"); f.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = f; g.fillRect(fx - 14, -WALL, 28, h + WALL + EDGE); }
  for (let x = 0; x <= cols; x++) { g.strokeStyle = x % 4 ? "rgba(205,232,255,0.13)" : "rgba(215,238,255,0.34)"; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x * ts, 0); g.lineTo(x * ts, h); g.stroke(); }
  for (let y = 0; y <= rows; y++) { g.strokeStyle = y % 4 ? "rgba(205,232,255,0.13)" : "rgba(215,238,255,0.34)"; g.beginPath(); g.moveTo(0, y * ts); g.lineTo(w, y * ts); g.stroke(); }
  g.strokeStyle = "rgba(230,244,255,0.75)"; g.lineWidth = 1.6; g.strokeRect(0, 0, w, h); g.lineWidth = 0.8; g.strokeRect(-EDGE + 5, -WALL + 6, w + EDGE * 2 - 10, h + WALL + EDGE - 11);
  g.fillStyle = "rgba(225,242,255,0.85)"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "500 9.5px 'IBM Plex Mono', monospace";
  for (let x = 0; x < cols; x++) g.fillText(String(x + 1).padStart(2, "0"), (x + 0.5) * ts, -9);
  for (let y = 0; y < rows; y++) g.fillText(String.fromCharCode(65 + y), -11, (y + 0.5) * ts);
  // centred: the corners belong to the Design Mode label and the view switches
  g.font = "700 13px 'Chakra Petch', sans-serif"; g.fillText(title.toUpperCase().slice(0, 40), w / 2, -39);
  g.font = "500 8.5px 'IBM Plex Mono', monospace"; g.fillText("MACHINE HALL · SCALE 1:20 · DWG 0001", w / 2, -24);
  return c;
}

/** Slanted light from a window, brightest at the sill. */
export function bakeShaft(): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 160; c.height = 256;
  const g = c.getContext("2d")!;
  const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, "rgba(255,255,255,0.75)"); l.addColorStop(0.5, "rgba(255,255,255,0.22)"); l.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = l; g.filter = "blur(5px)";
  for (let k = 0; k < 4; k++) { const x = 14 + k * 17; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 13, 0); g.lineTo(x + 58, 256); g.lineTo(x + 38, 256); g.fill(); }
  return c;
}
