import { lin, noise, rad, rr, TAU, type G } from "../paint";
import { EDGE, sheet, WALL } from "../room";

// The campus, 2018: poured epoxy, daylight falling between the ducts, and a roller door big enough for a transformer.

/** Left edge of each gap between the ducts, in tiles. */
export const GAPS = [1.4, 7.1, 12.8, 18.5];

export function bakeCampus(cols: number, rows: number, ts: number): HTMLCanvasElement {
  const w = cols * ts, h = rows * ts, [c, g] = sheet(w, h), n = noise(2018);
  g.fillStyle = "#0b1112"; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  for (const [x0, x1, x] of [[-EDGE, 0, -EDGE], [w + EDGE, w, w]] as const) { g.fillStyle = lin(g, x0, 0, x1, 0, [0, "#0b1112"], [1, "#58666a"]); g.fillRect(x, -WALL, EDGE, h + WALL + EDGE); }
  g.fillStyle = lin(g, 0, h, 0, h + EDGE, [0, "#4a575b"], [1, "#0b1112"]); g.fillRect(-EDGE, h, w + EDGE * 2, EDGE);
  // epoxy: one poured sheet, clouded, with a saw cut every four tiles
  g.fillStyle = lin(g, 0, 0, w, h, [0, "#8b9896"], [0.5, "#7d8b8a"], [1, "#6f7d7e"]); g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  for (let i = 0; i < 90; i++) { const x = n() * w, y = n() * h, r = 40 + n() * 130; g.fillStyle = rad(g, x, y, r, [0, n() > 0.5 ? "rgba(214,232,228,0.07)" : "rgba(30,46,48,0.08)"], [1, "rgba(120,136,134,0)"]); g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = n() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(10,24,26,0.14)"; g.fillRect(n() * w, n() * h, 1, 1); }
  for (let i = 0; i < 26; i++) { const x = n() * w, y = n() * h, an = n() * TAU, l = 30 + n() * 110; g.strokeStyle = "rgba(20,30,32,0.10)"; g.lineWidth = 2.4; g.beginPath(); g.arc(x, y, l, an, an + 0.5 + n() * 0.6); g.stroke(); }
  g.restore();
  // the grid is only a faint mark in the resin; the saw cuts are real
  for (let x = 1; x < cols; x++) { const cut = x % 4 === 0; g.fillStyle = cut ? "rgba(14,26,28,0.55)" : "rgba(20,36,38,0.17)"; g.fillRect(x * ts - (cut ? 0.8 : 0.4), 0, cut ? 1.6 : 0.8, h); if (cut) { g.fillStyle = "rgba(235,250,246,0.22)"; g.fillRect(x * ts + 0.9, 0, 0.7, h); } }
  for (let y = 1; y < rows; y++) { const cut = y % 4 === 0; g.fillStyle = cut ? "rgba(14,26,28,0.55)" : "rgba(20,36,38,0.17)"; g.fillRect(0, y * ts - (cut ? 0.8 : 0.4), w, cut ? 1.6 : 0.8); if (cut) { g.fillStyle = "rgba(235,250,246,0.22)"; g.fillRect(0, y * ts + 0.9, w, 0.7); } }
  // walkway: two turquoise lines and a stencil
  g.strokeStyle = "rgba(24,170,150,0.75)"; g.lineWidth = 3.2; g.strokeRect(10, 10, w - 20, h - 20); g.strokeStyle = "rgba(24,170,150,0.35)"; g.lineWidth = 1.2; g.strokeRect(16, 16, w - 32, h - 32);
  g.save(); g.font = "700 26px 'Chakra Petch', sans-serif"; g.textAlign = "right"; g.textBaseline = "alphabetic"; g.fillStyle = "rgba(24,120,108,0.30)"; g.fillText("HALL 5", w - 30, h - 30); g.restore();
  for (const x of [5.5, 13.5]) { const X = x * ts, Y = h - 32; g.fillStyle = "#3b484b"; rr(g, X, Y, 66, 9, 1.4); g.fill(); g.fillStyle = "#0b1112"; for (let k = 0; k < 15; k++) g.fillRect(X + 3 + k * 4.1, Y + 1.8, 2.2, 5.4); }
  wall(g, w, ts, n);
  g.fillStyle = lin(g, 0, 0, 0, ts * 0.9, [0, "rgba(4,12,13,0.6)"], [1, "rgba(4,12,13,0)"]); g.fillRect(0, 0, w, ts);
  const v = g.createRadialGradient(w / 2, h * 0.44, h * 0.3, w / 2, h * 0.44, w * 0.64); v.addColorStop(0, "rgba(6,14,16,0.12)"); v.addColorStop(1, "rgba(5,12,14,0.66)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return c;
}

function wall(g: G, w: number, ts: number, n: () => number) {
  const T = -WALL;
  // sandwich panels
  g.fillStyle = lin(g, 0, T, 0, 0, [0, "#2a3437"], [0.25, "#7c8a8c"], [0.85, "#94a2a2"], [1, "#39464a"]); g.fillRect(-EDGE, T, w + EDGE * 2, WALL);
  for (let x = -EDGE; x < w + EDGE; x += 26) { g.fillStyle = "rgba(20,30,32,0.35)"; g.fillRect(x, T, 1, WALL); g.fillStyle = "rgba(255,255,255,0.14)"; g.fillRect(x + 1, T, 1, WALL); }
  // two ducts the size of a car, with their hangers
  for (const [x0, x1] of [[4.1, 10.4], [16.6, 20.6]]) {
    const X = x0 * ts, L = (x1 - x0) * ts; g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(X + 3, T + 27, L, 7);
    g.fillStyle = lin(g, 0, T + 2, 0, T + 28, [0, "#4e5c60"], [0.25, "#e6eeee"], [0.45, "#b7c4c5"], [0.85, "#5c6a6e"], [1, "#2f3a3d"]); g.fillRect(X, T + 2, L, 26);
    for (let x = X; x < X + L; x += 15) { g.fillStyle = "rgba(20,32,34,0.35)"; g.fillRect(x, T + 2, 0.8, 26); } for (let x = X + 34; x < X + L; x += 78) { g.fillStyle = "#29363a"; g.fillRect(x, T, 3.4, 30); }
    g.fillStyle = "#1c2628"; rr(g, X + L / 2 - 22, T + 9, 44, 12, 1); g.fill(); g.fillStyle = "#aebcbd"; for (let k = 0; k < 9; k++) g.fillRect(X + L / 2 - 19 + k * 4.4, T + 11, 2, 8);
  }
  // the mains: cold on top, warm below, valves on both
  const px = 4.1 * ts, pl = 16.5 * ts;
  for (const [y, a, b] of [[T + 36, "#1fa694", "#b4fff2"], [T + 47, "#c0643a", "#ffd3b4"]] as const) { g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(px, y + 5, pl, 6); g.fillStyle = lin(g, 0, y, 0, y + 8, [0, b], [0.35, a], [1, "#1a2628"]); g.fillRect(px, y, pl, 8); for (let x = px + 60; x < px + pl; x += 120) { g.fillStyle = "#c9d4d4"; g.fillRect(x, y - 1.6, 5, 11.2); g.fillStyle = "#e23c2c"; g.beginPath(); g.arc(x + 22, y + 4, 4.4, 0, TAU); g.fill(); g.fillStyle = "#7a1c12"; g.beginPath(); g.arc(x + 22, y + 4, 1.6, 0, TAU); g.fill(); } }
  // loss curve on the big display: it only ever wants to go down
  const sx = 11 * ts, sw = 5 * ts; g.fillStyle = "#0a1213"; rr(g, sx - 3, T + 3, sw + 6, 32, 2); g.fill(); g.fillStyle = lin(g, 0, T + 5, 0, T + 33, [0, "#0d2a29"], [1, "#061413"]); g.fillRect(sx, T + 6, sw, 26);
  g.strokeStyle = "#4fffe0"; g.lineWidth = 1.4; g.shadowColor = "#35e0c6"; g.shadowBlur = 6; g.beginPath(); for (let k = 0; k <= 80; k++) { const y = T + 9 + 19 * (1 - Math.exp(-k / 17)) + (n() - 0.5) * 3.4 * Math.exp(-k / 34); if (k) g.lineTo(sx + 4 + (k * (sw - 66)) / 80, y); else g.moveTo(sx + 4, y); } g.stroke(); g.shadowBlur = 0;
  g.fillStyle = "#d9fff8"; g.font = "700 11px 'Chakra Petch', sans-serif"; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText("LOSS 1.94", sx + sw - 5, T + 15); g.fillStyle = "rgba(160,235,224,0.75)"; g.font = "600 6px 'IBM Plex Mono', monospace"; g.fillText("STEP 48 211", sx + sw - 5, T + 26);
  // roller door, left, half a hand open: the only daylight at floor level
  const rx = 0.5 * ts, rw = 3.3 * ts; g.fillStyle = "#101819"; g.fillRect(rx - 4, T + 4, rw + 8, WALL - 4); for (let y = T + 7; y < -7; y += 5) { g.fillStyle = lin(g, 0, y, 0, y + 5, [0, "#d3dddd"], [0.7, "#8c9a9b"], [1, "#4c595c"]); g.fillRect(rx, y, rw, 4.6); } g.fillStyle = "#eafffb"; g.fillRect(rx, -5.4, rw, 4.4); g.fillStyle = lin(g, 0, 0, 0, 60, [0, "rgba(226,255,249,0.42)"], [1, "rgba(226,255,249,0)"]); g.beginPath(); g.moveTo(rx, 0); g.lineTo(rx + rw, 0); g.lineTo(rx + rw + 22, 60); g.lineTo(rx - 22, 60); g.fill();
  g.fillStyle = "#1d3a37"; g.font = "700 20px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.fillText("5", rx + rw / 2, T + 27);
  // a person door and its lamp
  const dx = 21.6 * ts; g.fillStyle = "#101819"; g.fillRect(dx - 3, T + 7, 48, WALL - 7); g.fillStyle = lin(g, dx, 0, dx + 42, 0, [0, "#147a6d"], [0.5, "#1c9c8b"], [1, "#0f5f56"]); g.fillRect(dx, T + 10, 42, WALL - 11); g.fillStyle = "rgba(200,255,245,0.65)"; rr(g, dx + 25, T + 16, 9, 18, 1.2); g.fill(); g.fillStyle = "#e6eeee"; g.fillRect(dx + 5, T + 34, 7, 2.6); g.fillStyle = "#3dff9a"; rr(g, dx + 8, T + 1.4, 26, 5, 1); g.fill(); g.fillStyle = rad(g, dx + 21, T + 4, 26, [0, "rgba(90,255,170,0.4)"], [1, "rgba(90,255,170,0)"]); g.fillRect(dx - 6, T, 54, 30);
}

/** Daylight between two ducts: a wide soft bar with a sharper edge where the steel cuts it. */
export function bakeDaylight(): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 200; c.height = 480;
  const g = c.getContext("2d")!; g.filter = "blur(18px)"; g.fillStyle = "rgba(255,255,255,0.55)"; g.beginPath(); g.moveTo(52, 20); g.lineTo(128, 20); g.lineTo(156, 452); g.lineTo(44, 452); g.fill(); g.filter = "blur(4px)"; g.fillStyle = "rgba(255,255,255,0.34)"; g.beginPath(); g.moveTo(66, 12); g.lineTo(114, 12); g.lineTo(136, 440); g.lineTo(62, 440); g.fill();
  return c;
}
