import { lin, noise, rad, rr, TAU, type G } from "../paint";
import { EDGE, sheet, WALL } from "../room";

// The hall, 1996: no windows, a pale floor full of holes, blue light, and a glass room where three people watch
// numbers that must not move.

/** Left edge of each strip of blue light, in tiles. */
export const STRIPS = [2.2, 9.6, 17];

export function bakeHall(cols: number, rows: number, ts: number): HTMLCanvasElement {
  const w = cols * ts, h = rows * ts, [c, g] = sheet(w, h), n = noise(1996);
  g.fillStyle = "#05080d"; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  for (const [x0, x1, x] of [[-EDGE, 0, -EDGE], [w + EDGE, w, w]] as const) { g.fillStyle = lin(g, x0, 0, x1, 0, [0, "#05080d"], [1, "#28323e"]); g.fillRect(x, -WALL, EDGE, h + WALL + EDGE); }
  g.fillStyle = lin(g, 0, h, 0, h + EDGE, [0, "#212b36"], [1, "#05080d"]); g.fillRect(-EDGE, h, w + EDGE * 2, EDGE);
  // floor tiles: laminate, every fourth row perforated for the cold air
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const k = n() * 5 - 2.5, X = x * ts, Y = y * ts, holes = y % 4 === 3, b = holes ? [66, 76, 88] : [84, 94, 106];
    g.fillStyle = `rgb(${b[0] + k},${b[1] + k},${b[2] + k})`; g.fillRect(X, Y, ts, ts);
    if (holes) { g.fillStyle = "rgba(4,9,15,0.62)"; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc(X + 5.2 + i * 4.8, Y + 5.2 + j * 4.8, 1.25, 0, TAU); g.fill(); } g.fillStyle = "rgba(90,180,255,0.05)"; g.fillRect(X, Y, ts, ts); }
    else for (let i = 0; i < 8; i++) { g.fillStyle = n() > 0.5 ? "rgba(220,235,255,0.06)" : "rgba(5,12,22,0.10)"; g.fillRect(X + n() * ts, Y + n() * ts, 1 + n() * 3, 0.8); }
    g.fillStyle = "rgba(230,242,255,0.16)"; g.fillRect(X, Y, ts, 1); g.fillRect(X, Y, 1, ts); g.fillStyle = "rgba(2,7,14,0.5)"; g.fillRect(X, Y + ts - 1, ts, 1); g.fillRect(X + ts - 1, Y, 1, ts);
  }
  // aisle markings, worn where the pallet jacks turn
  g.strokeStyle = "rgba(90,170,255,0.45)"; g.lineWidth = 2.6; g.strokeRect(9, 9, w - 18, h - 18);
  g.fillStyle = "rgba(255,206,84,0.34)"; for (let i = 0; i < 9; i++) { g.beginPath(); const x = w - 130 + i * 12; g.moveTo(x, h - 8); g.lineTo(x + 6, h - 8); g.lineTo(x + 14, h - 20); g.lineTo(x + 8, h - 20); g.fill(); }
  wall(g, w, ts, n);
  g.fillStyle = lin(g, 0, 0, 0, ts, [0, "rgba(2,5,10,0.66)"], [1, "rgba(2,5,10,0)"]); g.fillRect(0, 0, w, ts);
  const v = g.createRadialGradient(w / 2, h * 0.46, h * 0.28, w / 2, h * 0.46, w * 0.62); v.addColorStop(0, "rgba(3,8,16,0.18)"); v.addColorStop(1, "rgba(3,8,16,0.74)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return c;
}

function wall(g: G, w: number, ts: number, n: () => number) {
  const T = -WALL;
  g.fillStyle = lin(g, 0, T, 0, 0, [0, "#0d131b"], [0.3, "#2b3744"], [0.85, "#36444f"], [1, "#131a22"]); g.fillRect(-EDGE, T, w + EDGE * 2, WALL);
  for (let x = -EDGE; x < w + EDGE; x += 11) { g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(x, T + 5, 5, WALL - 10); }
  // the watch: glass, three backs, and a wall of screens
  const x0 = 0.8 * ts, gw = 6.4 * ts, y0 = T + 8, gh = 36;
  g.fillStyle = "#0b1016"; rr(g, x0 - 4, y0 - 4, gw + 8, gh + 8, 2); g.fill(); g.fillStyle = lin(g, 0, y0, 0, y0 + gh, [0, "#0a1a2c"], [1, "#050c15"]); g.fillRect(x0, y0, gw, gh);
  for (let i = 0; i < 7; i++) { const x = x0 + 8 + i * 38, y = y0 + 3; g.fillStyle = "#0d2b48"; g.fillRect(x, y, 33, 17); g.strokeStyle = i % 3 === 1 ? "#6dffb0" : "#5ab4ff"; g.lineWidth = 1; g.beginPath(); for (let k = 0; k <= 10; k++) { const yy = y + 12 - (0.5 + 0.5 * Math.sin(k * 0.9 + i)) * 8 - n() * 1.5; if (k) g.lineTo(x + 1.5 + k * 3, yy); else g.moveTo(x + 1.5, yy); } g.stroke(); g.fillStyle = i === 4 ? "#ff5a48" : "rgba(130,190,255,0.5)"; g.fillRect(x + 1.5, y + 14.4, 8 + n() * 18, 1.2); }
  for (const [x, s] of [[62, 1], [140, 0.94], [214, 1.04]]) { const X = x0 + x, Y = y0 + gh; g.fillStyle = "#05080c"; g.beginPath(); g.arc(X, Y - 14 * s, 4.4 * s, 0, TAU); g.fill(); g.beginPath(); g.moveTo(X - 9 * s, Y); g.quadraticCurveTo(X - 8 * s, Y - 9 * s, X, Y - 9.6 * s); g.quadraticCurveTo(X + 8 * s, Y - 9 * s, X + 9 * s, Y); g.fill(); g.strokeStyle = "rgba(90,180,255,0.5)"; g.lineWidth = 0.8; g.beginPath(); g.arc(X, Y - 14 * s, 4.4 * s, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  g.fillStyle = "rgba(180,220,255,0.09)"; g.beginPath(); g.moveTo(x0 + 90, y0); g.lineTo(x0 + 122, y0); g.lineTo(x0 + 96, y0 + gh); g.lineTo(x0 + 64, y0 + gh); g.fill();
  // cable tray with yellow fibre, and the cold water mains
  const tx = 8 * ts, tw = 9.2 * ts; g.fillStyle = "#1b232c"; g.fillRect(tx, T + 9, tw, 13); for (let k = 0; k < 9; k++) { g.strokeStyle = ["#f0c63c", "#e8b42c", "#3f9de0", "#f0c63c", "#d8d8d0"][k % 5]; g.lineWidth = 1.1; g.beginPath(); g.moveTo(tx, T + 11 + k * 1.1); for (let x = 0; x <= tw; x += 40) g.lineTo(tx + x, T + 11 + k * 1.1 + Math.sin(x * 0.05 + k) * 0.7); g.stroke(); } g.strokeStyle = "#5c6974"; g.lineWidth = 1.4; g.strokeRect(tx, T + 9, tw, 13); for (let x = tx + 20; x < tx + tw; x += 46) { g.fillStyle = "#5c6974"; g.fillRect(x, T + 5, 2, 18); }
  for (const [y, a, b] of [[T + 28, "#2f7fc4", "#8fd0ff"], [T + 39, "#b04a3a", "#ffb09a"]] as const) { g.fillStyle = lin(g, 0, y, 0, y + 8, [0, b], [0.35, a], [1, "#121a22"]); g.fillRect(tx - 6, y, tw + 12, 8); for (let x = tx + 30; x < tx + tw; x += 92) { g.fillStyle = "#aab6be"; g.fillRect(x, y - 1.4, 5, 10.8); } }
  // the counter nobody wants to reset
  const cx = 17.9 * ts; g.fillStyle = "#0a0e13"; rr(g, cx, T + 9, 104, 37, 2); g.fill(); g.strokeStyle = "#4d5a66"; g.lineWidth = 1; g.stroke(); g.fillStyle = "#c9d6e0"; g.font = "700 6px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("DAYS WITHOUT AN OUTAGE", cx + 52, T + 16); g.fillStyle = "#1c0a08"; g.fillRect(cx + 24, T + 21, 56, 20); g.fillStyle = "#ff5a3c"; g.shadowColor = "#ff5a3c"; g.shadowBlur = 8; g.font = "700 17px 'Chakra Petch', sans-serif"; g.fillText("0 0 4", cx + 52, T + 32); g.shadowBlur = 0;
  // the only door
  const dx = 21.1 * ts; g.fillStyle = "#0a0e13"; g.fillRect(dx - 3, T + 6, 74, WALL - 6); g.fillStyle = lin(g, dx, 0, dx + 68, 0, [0, "#5a6a78"], [0.5, "#74879a"], [1, "#4a5866"]); g.fillRect(dx, T + 9, 68, WALL - 10); g.fillStyle = "rgba(4,8,12,0.6)"; g.fillRect(dx + 33.4, T + 9, 1.2, WALL - 10); g.fillStyle = "#101820"; g.fillRect(dx + 74, T + 24, 11, 16); g.fillStyle = "#ff5a48"; g.fillRect(dx + 77, T + 27, 5, 2.4); g.fillStyle = rad(g, dx + 79, T + 28, 12, [0, "rgba(255,90,72,0.5)"], [1, "rgba(255,90,72,0)"]); g.fillRect(dx + 66, T + 16, 26, 26);
}

/** A strip of blue light down an aisle. */
export function bakeStrip(): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 120; c.height = 480;
  const g = c.getContext("2d")!; g.filter = "blur(16px)"; g.fillStyle = "rgba(255,255,255,0.5)"; g.fillRect(34, 24, 52, 432); g.filter = "blur(5px)"; g.fillStyle = "rgba(255,255,255,0.75)"; g.fillRect(54, 18, 12, 444);
  return c;
}
