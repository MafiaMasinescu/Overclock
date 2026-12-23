import { lin, noise, rad, rr, TAU, type G } from "../paint";
import { EDGE, sheet, WALL } from "../room";

// The workshop, 1975: one long bench in a garage, a rubber mat printed with a grid, tools on the wall, rain outside,
// and lamps on arms that light the work and nothing else.

/** Where each lamp points, in tiles from the left. */
export const SPOTS = [0.2, 7.2, 14.4];

export function bakeBench(cols: number, rows: number, ts: number): HTMLCanvasElement {
  const w = cols * ts, h = rows * ts, [c, g] = sheet(w, h), n = noise(1975);
  // the bench itself: oiled wood shows around the mat
  g.fillStyle = "#1a110a"; g.fillRect(-EDGE, -WALL, w + EDGE * 2, h + WALL + EDGE);
  for (let i = 0; i < 90; i++) { const y = -6 + n() * (h + EDGE + 6); g.strokeStyle = n() > 0.5 ? `rgba(150,98,54,${0.1 + n() * 0.16})` : `rgba(0,0,0,${0.12 + n() * 0.2})`; g.lineWidth = 0.6 + n() * 1.6; g.beginPath(); g.moveTo(-EDGE, y); g.bezierCurveTo(w * 0.3, y + n() * 6 - 3, w * 0.6, y + n() * 6 - 3, w + EDGE, y + n() * 4 - 2); g.stroke(); }
  // the mat
  g.save(); g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 20; g.fillStyle = "#1c4636"; rr(g, -7, -5, w + 14, h + 14, 12); g.fill(); g.restore();
  g.fillStyle = lin(g, 0, 0, w, h, [0, "#23533f"], [0.5, "#1e4a38"], [1, "#193f30"]); rr(g, -7, -5, w + 14, h + 14, 12); g.fill();
  for (let i = 0; i < 5200; i++) { g.fillStyle = n() > 0.5 ? "rgba(190,235,205,0.045)" : "rgba(0,14,8,0.10)"; g.fillRect(n() * w, n() * h, 1 + n() * 1.6, 1 + n() * 1.2); }
  for (let x = 0; x <= cols; x++) { g.strokeStyle = x % 4 ? "rgba(196,238,206,0.13)" : "rgba(206,244,214,0.30)"; g.lineWidth = x % 4 ? 0.8 : 1.1; g.beginPath(); g.moveTo(x * ts, 0); g.lineTo(x * ts, h); g.stroke(); }
  for (let y = 0; y <= rows; y++) { g.strokeStyle = y % 4 ? "rgba(196,238,206,0.13)" : "rgba(206,244,214,0.30)"; g.lineWidth = y % 4 ? 0.8 : 1.1; g.beginPath(); g.moveTo(0, y * ts); g.lineTo(w, y * ts); g.stroke(); }
  g.fillStyle = "rgba(210,244,218,0.42)"; g.font = "600 7px 'IBM Plex Mono', monospace"; g.textAlign = "left"; g.textBaseline = "top"; for (let x = 0; x < cols; x += 4) g.fillText(String(x * 5), x * ts + 2.5, 2); for (let y = 4; y < rows; y += 4) g.fillText(String(y * 5), 2.5, y * ts + 2);
  // cuts, solder splashes, rings left by mugs, clipped leads
  g.lineCap = "round";
  for (let i = 0; i < 46; i++) { const x = n() * w, y = n() * h, a = n() * TAU, l = 14 + n() * 70; g.strokeStyle = `rgba(8,26,18,${0.2 + n() * 0.25})`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); g.strokeStyle = "rgba(200,240,212,0.10)"; g.beginPath(); g.moveTo(x + 0.8, y + 0.9); g.lineTo(x + 0.8 + Math.cos(a) * l, y + 0.9 + Math.sin(a) * l); g.stroke(); }
  for (const [x, y, r] of [[w * 0.905, h * 0.8, 27], [w * 0.925, h * 0.835, 27], [w * 0.05, h * 0.9, 24]]) { g.strokeStyle = "rgba(54,30,12,0.34)"; g.lineWidth = 3.2; g.beginPath(); g.arc(x, y, r, 0.4, 5.6); g.stroke(); g.lineWidth = 1; g.beginPath(); g.arc(x, y, r - 3, 1, 6.6); g.stroke(); }
  for (let i = 0; i < 60; i++) { const x = n() * w, y = n() * h; if (n() > 0.45) { g.fillStyle = "rgba(214,222,224,0.55)"; g.beginPath(); g.arc(x, y, 0.7 + n() * 1.1, 0, TAU); g.fill(); g.fillStyle = "rgba(255,255,255,0.7)"; g.fillRect(x - 0.4, y - 0.6, 0.6, 0.6); } else { const a = n() * TAU; g.strokeStyle = "rgba(208,216,218,0.5)"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); g.stroke(); } }
  wall(g, w, ts, n);
  g.fillStyle = lin(g, 0, 0, 0, ts, [0, "rgba(4,8,5,0.62)"], [1, "rgba(4,8,5,0)"]); g.fillRect(-EDGE, -4, w + EDGE * 2, ts);
  const v = g.createRadialGradient(w / 2, h * 0.45, h * 0.3, w / 2, h * 0.45, w * 0.62); v.addColorStop(0, "rgba(3,8,5,0.1)"); v.addColorStop(1, "rgba(3,8,5,0.5)"); g.fillStyle = v; g.fillRect(-EDGE, 0, w + EDGE * 2, h + EDGE);
  return c;
}

function wall(g: G, w: number, ts: number, n: () => number) {
  const T = -WALL;
  // pegboard
  g.fillStyle = lin(g, 0, T, 0, 0, [0, "#2a2118"], [0.5, "#54412c"], [1, "#2c2117"]); g.fillRect(-EDGE, T, w + EDGE * 2, WALL);
  g.fillStyle = "rgba(14,8,4,0.55)"; for (let x = -EDGE + 5; x < w + EDGE; x += 9) for (let y = T + 7; y < -8; y += 9) { g.beginPath(); g.arc(x, y, 1, 0, TAU); g.fill(); }
  g.fillStyle = "#120c07"; g.fillRect(-EDGE, -5, w + EDGE * 2, 5);
  const tool = (x: number, draw: () => void) => { g.save(); g.translate(x, T + 10); g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 4; g.shadowOffsetY = 2; draw(); g.restore(); };
  // window: a wet street at night
  const wx = 0.5 * ts, ww = 3.6 * ts; g.fillStyle = "#3b2a18"; g.fillRect(wx - 4, T + 6, ww + 8, 40); g.fillStyle = lin(g, 0, T + 10, 0, T + 42, [0, "#0b1626"], [1, "#1a2c3e"]); g.fillRect(wx, T + 10, ww, 32);
  g.save(); g.beginPath(); g.rect(wx, T + 10, ww, 32); g.clip(); for (const [x, y, r, col] of [[30, 24, 16, "255,190,96"], [104, 28, 11, "255,120,90"], [128, 20, 13, "150,220,255"]] as const) { g.fillStyle = rad(g, wx + x, T + 10 + y, r, [0, `rgba(${col},0.85)`], [0.3, `rgba(${col},0.3)`], [1, `rgba(${col},0)`]); g.fillRect(wx, T + 10, ww, 32); } g.strokeStyle = "rgba(190,220,240,0.35)"; g.lineWidth = 0.6; for (let i = 0; i < 46; i++) { const x = wx + n() * ww, y = T + 8 + n() * 30; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1.6, y + 5 + n() * 5); g.stroke(); } g.restore();
  g.fillStyle = "#3b2a18"; g.fillRect(wx + ww / 2 - 1.5, T + 8, 3, 36); g.fillRect(wx, T + 25, ww, 2);
  // screwdrivers and pliers
  ["#d8452e", "#e0a52a", "#2f8a5a", "#2f6fae", "#d8452e"].forEach((col, i) => tool(5 * ts + i * 11, () => { g.fillStyle = col; rr(g, -2.6, 0, 5.2, 13, 2); g.fill(); g.fillStyle = "#c6ced2"; g.fillRect(-0.8, 13, 1.6, 14 + (i % 3) * 3); }));
  for (const [i, col] of ["#b8362a", "#2c5f9a"].entries()) tool(6.55 * ts + i * 20, () => { g.strokeStyle = "#9aa5aa"; g.lineWidth = 3; g.beginPath(); g.moveTo(-2, 0); g.lineTo(2, 11); g.moveTo(2, 0); g.lineTo(-2, 11); g.stroke(); g.strokeStyle = col; g.lineWidth = 3.6; g.beginPath(); g.moveTo(2, 11); g.quadraticCurveTo(7, 20, 4, 31); g.moveTo(-2, 11); g.quadraticCurveTo(-7, 20, -4, 31); g.stroke(); });
  // drawers full of parts
  const dx = 8 * ts, tint = ["#d9d3bd", "#c84a34", "#e0a83a", "#4c9a6a", "#4a86b8", "#d9d3bd"]; g.fillStyle = "#1c262b"; rr(g, dx - 3, T + 6, 4.5 * ts + 6, 44, 2); g.fill();
  for (let r = 0; r < 4; r++) for (let k = 0; k < 13; k++) { const x = dx + k * 15.2, y = T + 9 + r * 10; g.fillStyle = "rgba(190,214,220,0.32)"; g.fillRect(x, y, 13.6, 8.6); g.fillStyle = tint[(k * 5 + r * 3) % 6]; g.fillRect(x + 1.5, y + 4.4, 10.6, 3); g.fillStyle = "#eef3f3"; g.fillRect(x + 4, y + 1, 5.6, 2); }
  // an oscilloscope on the shelf, always on
  const ox = 13.2 * ts; g.fillStyle = "#6f7c80"; rr(g, ox, T + 7, 92, 42, 3); g.fill(); g.fillStyle = "#4b575b"; rr(g, ox + 2, T + 9, 88, 38, 2); g.fill(); g.fillStyle = "#06170d"; rr(g, ox + 6, T + 13, 46, 30, 4); g.fill();
  g.strokeStyle = "rgba(120,255,160,0.18)"; g.lineWidth = 0.5; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(ox + 6 + i * 7.6, T + 13); g.lineTo(ox + 6 + i * 7.6, T + 43); g.stroke(); } for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(ox + 6, T + 13 + i * 7.5); g.lineTo(ox + 52, T + 13 + i * 7.5); g.stroke(); }
  g.strokeStyle = "#9dffb8"; g.shadowColor = "#4dff88"; g.shadowBlur = 6; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i <= 5; i++) { const x = ox + 8 + i * 8; g.lineTo(x, T + (i % 2 ? 20 : 35)); g.lineTo(x + 8 > ox + 50 ? ox + 50 : x + 8, T + (i % 2 ? 20 : 35)); } g.stroke(); g.shadowBlur = 0;
  for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { g.fillStyle = "#20292c"; g.beginPath(); g.arc(ox + 61 + k * 10.5, T + 20 + r * 14, 4, 0, TAU); g.fill(); g.strokeStyle = "#e6edee"; g.lineWidth = 0.9; g.beginPath(); g.moveTo(ox + 61 + k * 10.5, T + 20 + r * 14); g.lineTo(ox + 61 + k * 10.5 + Math.cos(k + r * 2) * 3.4, T + 20 + r * 14 + Math.sin(k + r * 2) * 3.4); g.stroke(); }
  // a printout everybody has made once
  const px = 16.1 * ts; g.save(); g.translate(px, T + 8); g.rotate(-0.025); g.fillStyle = "#eef2e6"; g.fillRect(0, 0, 74, 38); g.fillStyle = "rgba(130,190,150,0.35)"; for (let k = 0; k < 4; k++) g.fillRect(0, 3 + k * 9.4, 74, 4.7); g.fillStyle = "#cfd6c8"; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(3, 4 + k * 6.2, 1, 0, TAU); g.arc(71, 4 + k * 6.2, 1, 0, TAU); g.fill(); } g.fillStyle = "#2a3a30"; g.font = "600 6.6px 'IBM Plex Mono', monospace"; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillText("HELLO, WORLD", 9, 13); g.fillText("HELLO, WORLD", 9, 22.4); g.fillText("HELLO, WORLD", 9, 31.8); g.restore();
  // shelf of manuals and a phone
  const bx = 18.3 * ts; ["#8a2f2c", "#d8cfae", "#2c5a7a", "#d8a83a", "#3a6a4a", "#d8cfae", "#6a4a7a", "#b8472e", "#2c5a7a"].forEach((col, i) => { const hgt = 30 + ((i * 7) % 9); g.fillStyle = col; g.fillRect(bx + i * 9.4, T + 49 - hgt, 8.4, hgt); g.fillStyle = "rgba(255,255,255,0.55)"; g.fillRect(bx + i * 9.4 + 1.6, T + 54 - hgt, 5.2, 2); g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(bx + i * 9.4 + 7.2, T + 49 - hgt, 1.2, hgt); }); g.fillStyle = "#5c4428"; g.fillRect(bx - 6, T + 49, 98, 3);
  // the garage door, half up
  const gx = 20.7 * ts; g.fillStyle = "#171d20"; g.fillRect(gx - 3, T + 4, 118, WALL - 5); g.fillStyle = "#0a1420"; g.fillRect(gx, T + 34, 112, 19); for (let k = 0; k < 3; k++) { g.fillStyle = lin(g, 0, T + 6 + k * 9.4, 0, T + 15 + k * 9.4, [0, "#b9c2c2"], [0.85, "#8a9596"], [1, "#4a5456"]); g.fillRect(gx, T + 6 + k * 9.4, 112, 9); } g.fillStyle = "rgba(255,206,130,0.35)"; g.fillRect(gx + 14, T + 44, 30, 4); g.fillStyle = "#20292c"; g.fillRect(gx + 52, T + 30, 9, 3);
}

/** The round pool of a lamp on an arm, brightest off centre. */
export function bakeLampPool(): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = 320;
  const g = c.getContext("2d")!, l = g.createRadialGradient(150, 140, 8, 160, 160, 158);
  l.addColorStop(0, "rgba(255,255,255,0.95)"); l.addColorStop(0.35, "rgba(255,255,255,0.5)"); l.addColorStop(0.75, "rgba(255,255,255,0.14)"); l.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = l; g.fillRect(0, 0, 320, 320);
  return c;
}
