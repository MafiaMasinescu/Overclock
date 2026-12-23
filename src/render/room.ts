import { noise } from "./paint";

// The two floors of the facility: the 1946 machine room, and the cyanotype sheet it turns into in Design Mode.

export const WALL = 58; // visible height of the back wall
export const EDGE = 26; // side and front walls
export const ROOM_SCALE = 1.5;

type G = CanvasRenderingContext2D;

export function sheet(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement("canvas");
  c.width = (w + EDGE * 2) * ROOM_SCALE; c.height = (h + WALL + EDGE) * ROOM_SCALE;
  const g = c.getContext("2d")!;
  g.scale(ROOM_SCALE, ROOM_SCALE); g.translate(EDGE, WALL);
  return [c, g];
}

/** x positions (tile units) of the back-wall windows; the renderer hangs light shafts from them. */
export const WINDOWS = [3.2, 8.7, 14.2, 19.7];

export function bakeRoom(cols: number, rows: number, ts: number): HTMLCanvasElement {
  const w = cols * ts, h = rows * ts;
  const [c, g] = sheet(w, h);
  const n = noise(1946);
  // side and front walls
  g.fillStyle = "#0a0806"; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  const rim = g.createLinearGradient(-EDGE, 0, 0, 0); rim.addColorStop(0, "#0a0806"); rim.addColorStop(1, "#2b2118");
  g.fillStyle = rim; g.fillRect(-EDGE, -WALL, EDGE, h + WALL + EDGE);
  const rim2 = g.createLinearGradient(w + EDGE, 0, w, 0); rim2.addColorStop(0, "#0a0806"); rim2.addColorStop(1, "#2b2118");
  g.fillStyle = rim2; g.fillRect(w, -WALL, EDGE, h + WALL + EDGE);
  const rim3 = g.createLinearGradient(0, h, 0, h + EDGE); rim3.addColorStop(0, "#241b13"); rim3.addColorStop(1, "#0a0806");
  g.fillStyle = rim3; g.fillRect(-EDGE, h, w + EDGE * 2, EDGE);
  // linoleum
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const k = n() * 7 - 3.5, dark = (x + y) % 2;
    const b = dark ? [43, 35, 26] : [51, 42, 31];
    g.fillStyle = `rgb(${b[0] + k},${b[1] + k},${b[2] + k})`; g.fillRect(x * ts, y * ts, ts, ts);
    for (let i = 0; i < 16; i++) { g.fillStyle = n() > 0.5 ? "rgba(255,225,170,0.035)" : "rgba(0,0,0,0.10)"; g.fillRect(x * ts + n() * ts, y * ts + n() * ts, 1 + n() * 5, 0.7); }
    g.fillStyle = "rgba(255,230,180,0.05)"; g.fillRect(x * ts, y * ts, ts, 0.8); g.fillRect(x * ts, y * ts, 0.8, ts);
    g.fillStyle = "rgba(0,0,0,0.34)"; g.fillRect(x * ts, (y + 1) * ts - 0.9, ts, 0.9); g.fillRect((x + 1) * ts - 0.9, y * ts, 0.9, ts);
  }
  // scuffs and a worn safety line
  g.lineCap = "round";
  for (let i = 0; i < 70; i++) { const x = n() * w, y = n() * h, a = n() * 6.3, l = 10 + n() * 46; g.strokeStyle = `rgba(0,0,0,${0.05 + n() * 0.1})`; g.lineWidth = 0.8 + n() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 8, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  g.strokeStyle = "rgba(226,170,40,0.30)"; g.lineWidth = 3; g.setLineDash([26, 5, 40, 3]); g.strokeRect(9, 9, w - 18, h - 18); g.setLineDash([]);
  // back wall: plaster over green wainscot
  const pl = g.createLinearGradient(0, -WALL, 0, 0); pl.addColorStop(0, "#16130f"); pl.addColorStop(0.45, "#3d372b"); pl.addColorStop(0.62, "#4a4334"); pl.addColorStop(0.63, "#27332a"); pl.addColorStop(1, "#18211b");
  g.fillStyle = pl; g.fillRect(-EDGE, -WALL, w + EDGE * 2, WALL);
  g.fillStyle = "#6d5a3a"; g.fillRect(-EDGE, -WALL * 0.38, w + EDGE * 2, 2); g.fillStyle = "#120e0a"; g.fillRect(-EDGE, -4, w + EDGE * 2, 4);
  for (const wx of WINDOWS) {
    const x = wx * ts, ww = ts * 1.7, y = -WALL + 7, wh = 27;
    g.fillStyle = "#5e4a2c"; g.fillRect(x - 3, y - 3, ww + 6, wh + 6); g.fillStyle = "#0d1a26"; g.fillRect(x, y, ww, wh);
    g.fillStyle = "#4a3a22"; for (let k = 1; k < 4; k++) g.fillRect(x + (ww / 4) * k - 0.8, y, 1.6, wh); g.fillRect(x, y + wh / 2 - 0.8, ww, 1.6);
    g.fillStyle = "#7d6540"; g.fillRect(x - 5, y + wh + 3, ww + 10, 2.4);
  }
  // steam pipe, clock, notice, door
  g.strokeStyle = "#5b3a24"; g.lineWidth = 4; g.beginPath(); g.moveTo(-EDGE, -WALL + 3); g.lineTo(w + EDGE, -WALL + 3); g.stroke(); g.strokeStyle = "rgba(255,190,130,0.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-EDGE, -WALL + 2); g.lineTo(w + EDGE, -WALL + 2); g.stroke();
  const clock = 12.55 * ts; g.fillStyle = "#c9a05a"; g.beginPath(); g.arc(clock, -WALL + 21, 10, 0, 7); g.fill(); g.fillStyle = "#efe4c6"; g.beginPath(); g.arc(clock, -WALL + 21, 8, 0, 7); g.fill(); g.strokeStyle = "#20160c"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(clock, -WALL + 21); g.lineTo(clock, -WALL + 15); g.moveTo(clock, -WALL + 21); g.lineTo(clock + 4.4, -WALL + 23); g.stroke();
  const poster = (x: number, bg: string, fg: string, a: string, b: string) => { g.fillStyle = bg; g.fillRect(x, -WALL + 9, 34, 25); g.fillStyle = fg; g.textAlign = "center"; g.font = "700 7px 'Chakra Petch', sans-serif"; g.fillText(a, x + 17, -WALL + 19); g.fillText(b, x + 17, -WALL + 28); };
  poster(6.35 * ts, "#d8c79c", "#7a2416", "CHECK", "TWICE"); poster(17.4 * ts, "#23405a", "#ecdcb0", "KEEP IT", "COOL");
  const door = 22.4 * ts; g.fillStyle = "#1c120a"; g.fillRect(door - 3, -WALL + 6, 46, WALL - 6); g.fillStyle = "#4a3019"; g.fillRect(door, -WALL + 9, 40, WALL - 10); g.fillStyle = "#2e1d0f"; g.fillRect(door + 5, -WALL + 30, 30, 20); g.fillStyle = "rgba(255,214,140,0.55)"; g.fillRect(door + 6, -WALL + 13, 28, 12); g.fillStyle = "#e0b86a"; g.beginPath(); g.arc(door + 35, -WALL + 34, 1.8, 0, 7); g.fill();
  // contact shadow under the wall, corner falloff
  const sh = g.createLinearGradient(0, 0, 0, ts * 1.2); sh.addColorStop(0, "rgba(0,0,0,0.65)"); sh.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = sh; g.fillRect(0, 0, w, ts * 1.2);
  const v = g.createRadialGradient(w / 2, h * 0.45, h * 0.25, w / 2, h * 0.45, w * 0.62); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.62)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return c;
}

export function bakeBlueprint(cols: number, rows: number, ts: number, title: string, finished = 0): HTMLCanvasElement {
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
  g.font = "500 8.5px 'IBM Plex Mono', monospace"; g.fillText(`${["MACHINE HALL · SCALE 1:20", "COMPUTING CENTRE · SCALE 1:20", "WORKBENCH · SCALE 1:1", "HALL 1 · SCALE 1:20"][finished] ?? "SCALE 1:20"} · DWG ${String(finished + 1).padStart(4, "0")}`, w / 2, -24);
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
