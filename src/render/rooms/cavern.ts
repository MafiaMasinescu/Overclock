import { lin, noise, rad, rr, TAU, type G } from "../paint";
import { EDGE, sheet, WALL } from "../room";

// The laboratory, 2048: four hundred metres of rock overhead, slabs that float on air, and light that comes from nowhere in particular.

/** Left edge of each luminous panel overhead, in tiles. */
export const PANELS = [0.6, 6.4, 12.2, 18];

export function bakeCavern(cols: number, rows: number, ts: number): HTMLCanvasElement {
  const w = cols * ts, h = rows * ts, [c, g] = sheet(w, h), n = noise(2048);
  g.fillStyle = "#07060f"; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  for (const [x0, x1, x] of [[-EDGE, 0, -EDGE], [w + EDGE, w, w]] as const) { g.fillStyle = lin(g, x0, 0, x1, 0, [0, "#07060f"], [1, "#332f50"]); g.fillRect(x, -WALL, EDGE, h + WALL + EDGE); }
  g.fillStyle = lin(g, 0, h, 0, h + EDGE, [0, "#2a2644"], [1, "#07060f"]); g.fillRect(-EDGE, h, w + EDGE * 2, EDGE);
  // rubber between the slabs, then slabs of granite, four tiles wide, each on its own cushion
  g.fillStyle = "#0d0b18"; g.fillRect(0, 0, w, h);
  for (let sy = 0; sy < rows; sy += 4) for (let sx = 0; sx < cols; sx += 4) {
    const X = sx * ts + 2.4, Y = sy * ts + 2.4, S = 4 * ts - 4.8, k = n() * 7 - 3.5;
    g.fillStyle = "rgba(160,130,255,0.22)"; rr(g, X - 1.6, Y - 1.6, S + 3.2, S + 3.2, 5); g.fill();
    g.fillStyle = lin(g, X, Y, X + S, Y + S, [0, `rgb(${94 + k},${90 + k},${122 + k})`], [0.5, `rgb(${80 + k},${76 + k},${106 + k})`], [1, `rgb(${68 + k},${64 + k},${92 + k})`]); rr(g, X, Y, S, S, 4); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 260; i++) { const v = n(); g.fillStyle = v > 0.94 ? "rgba(230,220,255,0.35)" : v > 0.5 ? "rgba(200,190,240,0.09)" : "rgba(14,10,30,0.18)"; g.fillRect(X + n() * S, Y + n() * S, 0.8 + n() * 1.8, 0.8 + n() * 1.2); }
    for (let i = 0; i < 3; i++) { g.strokeStyle = "rgba(210,200,250,0.06)"; g.lineWidth = 1 + n() * 3; g.beginPath(); const y = Y + n() * S; g.moveTo(X, y); g.bezierCurveTo(X + S * 0.3, y + n() * 40 - 20, X + S * 0.6, y + n() * 60 - 30, X + S, y + n() * 50 - 25); g.stroke(); }
    g.restore();
    g.strokeStyle = "rgba(235,228,255,0.24)"; g.lineWidth = 1; g.beginPath(); g.moveTo(X + 4, Y + 0.8); g.lineTo(X + S - 4, Y + 0.8); g.moveTo(X + 0.8, Y + 4); g.lineTo(X + 0.8, Y + S - 4); g.stroke();
    for (const [x, y] of [[X + 7, Y + 7], [X + S - 7, Y + 7], [X + 7, Y + S - 7], [X + S - 7, Y + S - 7]]) { g.fillStyle = "#14112a"; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); g.strokeStyle = "rgba(225,190,110,0.8)"; g.lineWidth = 0.8; g.stroke(); }
  }
  // the grid itself: hairlines cut by a diamond saw
  g.fillStyle = "rgba(12,8,28,0.28)"; for (let x = 1; x < cols; x++) if (x % 4) g.fillRect(x * ts - 0.4, 0, 0.8, h); for (let y = 1; y < rows; y++) if (y % 4) g.fillRect(0, y * ts - 0.4, w, 0.8);
  wall(g, w, ts, n);
  g.fillStyle = lin(g, 0, 0, 0, ts, [0, "rgba(6,4,16,0.6)"], [1, "rgba(6,4,16,0)"]); g.fillRect(0, 0, w, ts);
  const v = g.createRadialGradient(w / 2, h * 0.46, h * 0.28, w / 2, h * 0.46, w * 0.62); v.addColorStop(0, "rgba(8,5,20,0.16)"); v.addColorStop(1, "rgba(6,4,16,0.74)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return c;
}

function wall(g: G, w: number, ts: number, n: () => number) {
  const T = -WALL;
  // living rock, layer upon layer, sprayed over only up to shoulder height
  g.fillStyle = lin(g, 0, T, 0, 0, [0, "#1a1628"], [0.5, "#3a3450"], [1, "#4a4464"]); g.fillRect(-EDGE, T, w + EDGE * 2, WALL);
  for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? "rgba(150,128,170,0.14)" : "rgba(14,10,26,0.26)"; g.beginPath(); const y = T + 2 + k * 4.4; g.moveTo(-EDGE, y); for (let x = -EDGE; x <= w + EDGE; x += 30) g.lineTo(x, y + Math.sin(x * 0.011 + k * 1.3) * 3.4 + n() * 2.4); for (let x = w + EDGE; x >= -EDGE; x -= 30) g.lineTo(x, y + 4.4 + Math.sin(x * 0.013 + k) * 3 + n() * 2.4); g.fill(); }
  for (let i = 0; i < 240; i++) { g.fillStyle = n() > 0.7 ? "rgba(230,215,255,0.28)" : "rgba(8,5,18,0.35)"; g.fillRect(-EDGE + n() * (w + EDGE * 2), T + n() * 40, 1 + n() * 3, 0.8 + n() * 1.6); }
  g.fillStyle = lin(g, 0, -18, 0, 0, [0, "#6a6488"], [1, "#353050"]); g.fillRect(-EDGE, -17, w + EDGE * 2, 17); g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(-EDGE, -17, w + EDGE * 2, 0.8);
  for (let x = 4; x < w; x += ts * 4) { g.fillStyle = lin(g, x - 5, 0, x + 5, 0, [0, "#8a84a8"], [0.4, "#c8c2e0"], [1, "#4a4466"]); g.fillRect(x - 4, T, 8, WALL); g.fillStyle = "#1d1930"; for (const y of [T + 8, T + 26, T + 46]) { g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); } }
  // seismograph: a drum of paper, and a line that is almost straight
  const sx = 1.1 * ts; g.fillStyle = "#100d20"; rr(g, sx - 5, T + 6, 134, 38, 3); g.fill(); g.fillStyle = lin(g, 0, T + 10, 0, T + 40, [0, "#8c8468"], [0.25, "#fbf4dc"], [0.7, "#e6dcb8"], [1, "#7a7258"]); g.fillRect(sx, T + 10, 124, 30); g.strokeStyle = "rgba(90,80,50,0.35)"; g.lineWidth = 0.5; for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(sx, T + 10 + k * 6); g.lineTo(sx + 124, T + 10 + k * 6); g.stroke(); } g.strokeStyle = "#5a2ad0"; g.lineWidth = 0.9; for (let r = 0; r < 4; r++) { g.beginPath(); for (let x = 0; x <= 124; x += 2) { const y = T + 16 + r * 6 + (n() - 0.5) * (r === 2 && x > 70 && x < 88 ? 7 : 0.8); if (x) g.lineTo(sx + x, y); else g.moveTo(sx, y); } g.stroke(); } g.fillStyle = "#e6b04a"; g.fillRect(sx + 104, T + 7, 2, 24); g.beginPath(); g.arc(sx + 105, T + 34, 2.4, 0, TAU); g.fill();
  // window into the next cave: another cryostat, asleep
  const x0 = 8.6 * ts, gw = 5.6 * ts; g.fillStyle = "#0b0916"; rr(g, x0 - 5, T + 5, gw + 10, 40, 5); g.fill(); g.fillStyle = lin(g, 0, T + 9, 0, T + 41, [0, "#1c1440"], [1, "#0a0718"]); rr(g, x0, T + 9, gw, 32, 3); g.fill(); g.save(); g.clip(); g.fillStyle = rad(g, x0 + gw / 2, T + 12, 90, [0, "rgba(170,130,255,0.55)"], [1, "rgba(120,80,255,0)"]); g.fillRect(x0, T + 9, gw, 32); for (const [dx, s] of [[0.24, 0.8], [0.5, 1], [0.77, 0.86]]) for (const [y, r] of [[0, 21], [7, 17], [14, 13], [20, 8]]) { const X = x0 + gw * dx, R = r * s; g.fillStyle = lin(g, X - R, 0, X + R, 0, [0, "#4a2e0c"], [0.4, "#ffe2a0"], [1, "#7a5018"]); g.fillRect(X - R, T + 10 + y * s, R * 2, 2.2); g.fillStyle = "rgba(255,210,130,0.5)"; for (const q of [-0.6, 0, 0.6]) g.fillRect(X + R * q, T + 10 + y * s, 0.7, 7 * s); } g.restore(); g.fillStyle = "rgba(255,255,255,0.09)"; g.beginPath(); g.moveTo(x0 + 40, T + 9); g.lineTo(x0 + 74, T + 9); g.lineTo(x0 + 52, T + 41); g.lineTo(x0 + 18, T + 41); g.fill();
  // the only rule of the house
  const qx = 15.6 * ts; g.fillStyle = "#0b0916"; rr(g, qx, T + 12, 106, 24, 4); g.fill(); g.strokeStyle = "rgba(183,155,255,0.6)"; g.lineWidth = 1; g.stroke(); g.save(); g.fillStyle = "#d8c8ff"; g.shadowColor = "#a47cff"; g.shadowBlur = 12; g.font = "700 14px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("Q U I E T", qx + 53, T + 25); g.restore();
  // the lift, and how far down it goes
  const dx = 20.5 * ts; g.fillStyle = "#0b0916"; g.fillRect(dx - 4, T + 3, 96, WALL - 3); g.fillStyle = lin(g, dx, 0, dx + 88, 0, [0, "#6e688c"], [0.25, "#aaa4c6"], [0.5, "#8a84a8"], [0.75, "#aaa4c6"], [1, "#5a5476"]); g.fillRect(dx, T + 17, 88, WALL - 18); g.fillStyle = "#0b0916"; g.fillRect(dx + 43.4, T + 17, 1.2, WALL - 18); g.fillStyle = "#070512"; g.fillRect(dx + 20, T + 5, 48, 10); g.fillStyle = "#ffc24a"; g.font = "700 8px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("\u2212400 m", dx + 44, T + 10.4);
}

/** Light from a panel the size of a room: no edge anywhere. */
export function bakePanel(): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 240; c.height = 480;
  const g = c.getContext("2d")!; g.filter = "blur(34px)"; g.fillStyle = "rgba(255,255,255,0.62)"; g.fillRect(56, 60, 128, 360);
  return c;
}
