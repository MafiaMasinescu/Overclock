import { lin, noise, rr, TAU, type G } from "../paint";
import { EDGE, sheet, WALL } from "../room";

// The computing centre of a bank, 1958: raised floor, fluorescent light, a wall of reels, and glass so that
// the people in the corridor can look in.

/** Left edge of each row of ceiling lights, in tiles. */
export const LIGHTS = [1.6, 7.6, 13.6, 19.4];

export function bakeCentre(cols: number, rows: number, ts: number): HTMLCanvasElement {
  const w = cols * ts, h = rows * ts, [c, g] = sheet(w, h), n = noise(1958);
  g.fillStyle = "#0a0f12"; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  for (const [x0, x1, x] of [[-EDGE, 0, -EDGE], [w + EDGE, w, w]] as const) { g.fillStyle = lin(g, x0, 0, x1, 0, [0, "#0a0f12"], [1, "#3a484d"]); g.fillRect(x, -WALL, EDGE, h + WALL + EDGE); }
  g.fillStyle = lin(g, 0, h, 0, h + EDGE, [0, "#313d42"], [1, "#0a0f12"]); g.fillRect(-EDGE, h, w + EDGE * 2, EDGE);
  // floor panels: vinyl over steel, waxed every night
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const k = n() * 6 - 3, b = (x + y) % 2 ? [92, 98, 96] : [101, 106, 102], X = x * ts, Y = y * ts;
    g.fillStyle = `rgb(${b[0] + k},${b[1] + k},${b[2] + k})`; g.fillRect(X, Y, ts, ts);
    for (let i = 0; i < 9; i++) { const px = n() * ts, py = n() * ts; g.fillStyle = n() > 0.5 ? "rgba(235,240,232,0.10)" : "rgba(24,34,36,0.12)"; g.beginPath(); g.ellipse(X + px, Y + py, 1 + n() * 3.4, 0.5 + n() * 0.8, n() * 3, 0, TAU); g.fill(); }
    g.fillStyle = "rgba(255,255,255,0.13)"; g.fillRect(X, Y, ts, 0.9); g.fillRect(X, Y, 0.9, ts);
    g.fillStyle = "rgba(10,18,20,0.42)"; g.fillRect(X, Y + ts - 0.9, ts, 0.9); g.fillRect(X + ts - 0.9, Y, 0.9, ts);
    // lifting sockets in the corners of every other panel, and perforated ones along the walls
    if ((x * 7 + y * 3) % 11 === 0) for (const [dx, dy] of [[7, 7], [ts - 7, ts - 7]]) { g.fillStyle = "rgba(18,26,28,0.7)"; g.beginPath(); g.arc(X + dx, Y + dy, 1.7, 0, TAU); g.fill(); g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(X + dx - 1, Y + dy + 1.2, 2, 0.5); }
    if (y === rows - 1 && x % 4 === 1) { g.fillStyle = "rgba(12,20,22,0.62)"; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.beginPath(); g.arc(X + 7 + i * 6, Y + 7 + j * 6, 1.3, 0, TAU); g.fill(); } }
  }
  // wheel marks of the tape trolleys
  g.lineCap = "round";
  for (let i = 0; i < 16; i++) { const y = n() * h, x = n() * w, l = 60 + n() * 180; for (const o of [0, 13]) { g.strokeStyle = `rgba(20,28,30,${0.05 + n() * 0.06})`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y + o); g.bezierCurveTo(x + l * 0.4, y + o + n() * 20 - 10, x + l * 0.7, y + o + 14, x + l, y + o + n() * 24); g.stroke(); } }
  g.strokeStyle = "rgba(120,206,232,0.42)"; g.lineWidth = 2.4; g.strokeRect(9, 9, w - 18, h - 18);
  wall(g, w, ts, n);
  // light falls off towards the corners
  g.fillStyle = lin(g, 0, 0, 0, ts, [0, "rgba(4,10,12,0.6)"], [1, "rgba(4,10,12,0)"]); g.fillRect(0, 0, w, ts);
  const v = g.createRadialGradient(w / 2, h * 0.46, h * 0.3, w / 2, h * 0.46, w * 0.64); v.addColorStop(0, "rgba(6,14,18,0.12)"); v.addColorStop(1, "rgba(6,14,18,0.66)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return c;
}

function wall(g: G, w: number, ts: number, n: () => number) {
  const T = -WALL;
  g.fillStyle = lin(g, 0, T, 0, 0, [0, "#1d282c"], [0.2, "#5f7478"], [0.85, "#738a8c"], [0.86, "#2c393d"], [1, "#1a2428"]); g.fillRect(-EDGE, T, w + EDGE * 2, WALL);
  for (let x = -EDGE; x < w + EDGE; x += ts * 1.5) { g.fillStyle = "rgba(10,18,20,0.35)"; g.fillRect(x, T + 6, 0.9, WALL - 14); }
  // ceiling edge with the ends of the light fittings
  g.fillStyle = "#11191c"; g.fillRect(-EDGE, T, w + EDGE * 2, 5);
  for (const x of LIGHTS) { g.fillStyle = "#eefaff"; g.shadowColor = "#bfe9ff"; g.shadowBlur = 14; g.fillRect(x * ts + 14, T + 1.4, 120, 2.6); g.shadowBlur = 0; }
  // the corridor behind glass, with people looking in
  const gx = 1.1 * ts, gw = 5.2 * ts, gy = T + 9, gh = 32;
  g.fillStyle = "#1a2226"; rr(g, gx - 3, gy - 3, gw + 6, gh + 6, 1.5); g.fill();
  g.fillStyle = lin(g, 0, gy, 0, gy + gh, [0, "#e8d6a6"], [0.7, "#b49a68"], [1, "#6f5c3c"]); g.fillRect(gx, gy, gw, gh);
  g.save(); g.beginPath(); g.rect(gx, gy, gw, gh); g.clip();
  const people: [number, string, number][] = [[26, "#2f3b48", 1], [44, "#6b3340", 0.92], [112, "#38414a", 1.02], [128, "#7a6a4a", 0.7], [186, "#2d3f3a", 0.98]];
  for (const [px, col, s] of people) {
    const x = gx + px, y = gy + gh;
    g.fillStyle = "#3a2a20"; g.beginPath(); g.arc(x, y - 22 * s, 3.7 * s, 0, TAU); g.fill(); g.fillStyle = "#d9a883"; g.beginPath(); g.arc(x, y - 21 * s, 3.1 * s, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.moveTo(x - 6.5 * s, y); g.lineTo(x - 5.4 * s, y - 14 * s); g.quadraticCurveTo(x, y - 19 * s, x + 5.4 * s, y - 14 * s); g.lineTo(x + 6.5 * s, y); g.fill();
    g.fillStyle = "rgba(255,255,255,0.7)"; g.beginPath(); g.moveTo(x - 1.6 * s, y - 16.4 * s); g.lineTo(x + 1.6 * s, y - 16.4 * s); g.lineTo(x, y - 10 * s); g.fill();
  }
  g.fillStyle = "rgba(190,230,245,0.16)"; g.fillRect(gx, gy, gw, gh);
  g.fillStyle = "rgba(255,255,255,0.22)"; for (const o of [30, 128]) { g.beginPath(); g.moveTo(gx + o, gy); g.lineTo(gx + o + 16, gy); g.lineTo(gx + o - 4, gy + gh); g.lineTo(gx + o - 20, gy + gh); g.fill(); }
  g.restore();
  g.fillStyle = "#1a2226"; for (const k of [1, 2]) g.fillRect(gx + (gw / 3) * k - 1.2, gy, 2.4, gh);
  // tape library
  const lx = 7.1 * ts, lw = 6.6 * ts; g.fillStyle = "#1b2529"; rr(g, lx - 3, T + 8, lw + 6, 37, 1.5); g.fill();
  const spines = ["#d9d3bd", "#3f7f96", "#b8472e", "#d8a83e", "#4d8a66", "#7a86a8", "#e6e2d2"];
  for (let r = 0; r < 3; r++) { g.fillStyle = "#0d1417"; g.fillRect(lx, T + 10 + r * 11.4, lw, 10); for (let x = lx + 1.5; x < lx + lw - 4; x += 4.7) { if (n() < 0.07) continue; const col = spines[Math.floor(n() * spines.length)]; g.fillStyle = col; g.fillRect(x, T + 11 + r * 11.4, 3.9, 9); g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(x + 3.1, T + 11 + r * 11.4, 0.8, 9); g.fillStyle = "rgba(255,255,255,0.75)"; g.fillRect(x + 0.7, T + 13 + r * 11.4, 2.1, 2.6); } }
  // clocks for the bank's three offices
  ([["NEW YORK", 5], ["LONDON", 10], ["TOKYO", 19]] as const).forEach(([name, hr], i) => {
    const x = (14.7 + i * 1.12) * ts, y = T + 21; g.fillStyle = "#20292d"; g.beginPath(); g.arc(x, y, 10.6, 0, TAU); g.fill(); g.fillStyle = "#f4f7f4"; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill();
    g.strokeStyle = "#1a2226"; g.lineWidth = 0.7; for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.beginPath(); g.moveTo(x + Math.cos(a) * 7.4, y + Math.sin(a) * 7.4); g.lineTo(x + Math.cos(a) * 8.6, y + Math.sin(a) * 8.6); g.stroke(); }
    const a = (hr / 12) * TAU - Math.PI / 2; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 4.6, y + Math.sin(a) * 4.6); g.stroke(); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 7); g.stroke(); g.fillStyle = "#c63a2a"; g.beginPath(); g.arc(x, y, 1.1, 0, TAU); g.fill();
    g.fillStyle = "#e6eef0"; g.font = "600 4.6px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.fillText(name, x, y + 17.5);
  });
  // the notice every punched card carried
  const px = 18.35 * ts; g.fillStyle = "#e9dcb4"; g.fillRect(px, T + 9, 78, 32); g.fillStyle = "#2b2a24"; g.font = "700 6.4px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.fillText("DO NOT FOLD,", px + 39, T + 18); g.fillText("SPINDLE", px + 39, T + 26); g.fillText("OR MUTILATE", px + 39, T + 34);
  g.fillStyle = "#2b2a24"; for (let k = 0; k < 12; k++) g.fillRect(px + 4 + k * 6.1, T + 37 + (k % 3), 1.6, 2.6);
  // steel door with wired glass
  const door = 21.1 * ts; g.fillStyle = "#1a2226"; g.fillRect(door - 3, T + 6, 92, WALL - 6);
  for (const o of [0, 44]) { g.fillStyle = lin(g, door + o, 0, door + o + 42, 0, [0, "#5d767c"], [1, "#465a60"]); g.fillRect(door + o, T + 9, 42, WALL - 10); g.fillStyle = "#e6d5a4"; g.fillRect(door + o + 11, T + 14, 20, 20); g.strokeStyle = "rgba(40,50,54,0.55)"; g.lineWidth = 0.5; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(door + o + 11 + k * 4, T + 14); g.lineTo(door + o + 11 + k * 4, T + 34); g.moveTo(door + o + 11, T + 14 + k * 4); g.lineTo(door + o + 31, T + 14 + k * 4); g.stroke(); } }
  g.fillStyle = "#dfe8ea"; g.fillRect(door + 37, T + 36, 2.4, 9); g.fillRect(door + 47, T + 36, 2.4, 9);
}

/** A ceiling fitting as the waxed floor gives it back. */
export function bakeTubeLight(): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 96; c.height = 400;
  const g = c.getContext("2d")!; g.filter = "blur(9px)";
  for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(255,255,255,${0.85 - k * 0.14})`; g.fillRect(30, 22 + k * 94, 12, 70); g.fillRect(54, 22 + k * 94, 12, 70); }
  g.filter = "blur(22px)"; for (let k = 0; k < 4; k++) { g.fillStyle = "rgba(255,255,255,0.30)"; g.fillRect(16, 18 + k * 94, 64, 80); }
  return c;
}
