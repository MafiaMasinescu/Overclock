import type { PersonId, Station } from "../sim/prologue";
import { BAKE, brass, canvas, lin, noise, rad, rr, TAU, type G } from "./paint";

// The computing room of 1946: desks, people seen from above, and the sheets that travel between them.
// Sizes are in hall pixels (one tile is 44), like the machines that take this floor over later.

export const DESK_W = 150, DESK_H = 88;
const PAD = 14;

/** Soft round light, tinted where it is drawn. */
export function bakeGlow(r: number, gr: number, b: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const col = (a: number) => `rgba(${r},${gr},${b},${a})`;
  g.fillStyle = rad(g, 64, 64, 64, [0, col(0.85)], [0.25, col(0.42)], [0.55, col(0.12)], [1, col(0)]);
  g.fillRect(0, 0, 128, 128);
  return c;
}

function wood(g: G, x: number, y: number, w: number, h: number, seed: number, hi = "#80573a", lo = "#4a2f1b") {
  g.fillStyle = lin(g, x, y, x, y + h, [0, hi], [1, lo]); g.fillRect(x, y, w, h);
  const n = noise(seed);
  for (let i = 0; i < h * 1.1; i++) {
    const yy = y + n() * h, len = w * (0.25 + n() * 0.75), x0 = x + n() * (w - len);
    g.strokeStyle = n() > 0.45 ? `rgba(30,15,5,${0.05 + n() * 0.13})` : `rgba(255,214,160,${0.02 + n() * 0.05})`; g.lineWidth = 0.4 + n() * 0.7;
    g.beginPath(); g.moveTo(x0, yy); g.bezierCurveTo(x0 + len * 0.3, yy + n() * 2 - 1, x0 + len * 0.6, yy + n() * 2 - 1, x0 + len, yy); g.stroke();
  }
}

function paper(g: G, x: number, y: number, w: number, h: number, a: number, lines: number, seed: number) {
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(a); g.translate(-w / 2, -h / 2);
  g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0.8, 1.4, w, h);
  g.fillStyle = lin(g, 0, 0, w, h, [0, "#f4ead0"], [1, "#dccba0"]); g.fillRect(0, 0, w, h);
  const n = noise(seed); g.strokeStyle = "rgba(40,50,80,0.6)"; g.lineWidth = 0.55;
  for (let i = 0; i < lines; i++) { const yy = 3 + i * ((h - 4) / lines); let xx = 2; g.beginPath(); while (xx < w - 3) { const l = 1.5 + n() * 3.4; g.moveTo(xx, yy); g.lineTo(Math.min(w - 2, xx + l), yy + n() * 0.6 - 0.3); xx += l + 1.3; } g.stroke(); }
  g.restore();
}

function book(g: G, x: number, y: number, w: number, h: number, a: number, col: string) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(1, 1.8, w, h);
  g.fillStyle = "#e6d8b4"; g.fillRect(0, h - 2, w, 2); g.fillStyle = col; rr(g, 0, 0, w, h - 1.2, 1); g.fill();
  g.fillStyle = "rgba(255,225,170,0.55)"; g.fillRect(3, 2.4, w - 6, 0.7); g.fillRect(3, h - 4.6, w - 6, 0.7); g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, 0, 2.2, h - 1.2);
  g.restore();
}

/** A desk with its tools. The person sits on the lower side. */
export function bakeDesk(at: Station): HTMLCanvasElement {
  const [c, g] = canvas(DESK_W, DESK_H, BAKE, PAD), W = DESK_W, H = DESK_H, top = H - 11;
  g.save(); g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 9 * BAKE; g.shadowOffsetY = 6 * BAKE; g.fillStyle = "#2a1a0e"; rr(g, 1, 1, W - 2, H - 2, 3); g.fill(); g.restore();
  g.save(); rr(g, 1, 1, W - 2, H - 2, 3); g.clip();
  wood(g, 1, 1, W - 2, top, W + at.length * 31);
  g.fillStyle = lin(g, 0, top, 0, H, [0, "#54361f"], [1, "#24150b"]); g.fillRect(1, top, W - 2, 11);
  g.restore();
  g.fillStyle = "rgba(255,220,170,0.28)"; g.fillRect(3, 1.8, W - 6, 0.9); g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(1, top - 0.6, W - 2, 1);
  for (const x of [9, W - 43]) { g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 0.8; g.strokeRect(x, top + 2.2, 34, 6.2); g.fillStyle = brass(g, x + 13, top + 4, 8, 2.4); rr(g, x + 13, top + 4, 8, 2.2, 1); g.fill(); }
  // blotter
  g.fillStyle = "#5e4426"; rr(g, 43, 29, 64, 43, 1.5); g.fill(); g.fillStyle = lin(g, 45, 31, 105, 70, [0, "#2f5a45"], [1, "#1c3a2c"]); g.fillRect(45, 31, 60, 39);
  g.fillStyle = brass(g, 43, 29, 64, 43); for (const [x, y, a] of [[43, 29, 0], [107, 29, 1], [107, 72, 2], [43, 72, 3]] as const) { g.save(); g.translate(x, y); g.rotate((a * Math.PI) / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(7, 0); g.lineTo(0, 7); g.fill(); g.restore(); }
  switch (at) {
    case "lookup": {
      // the reference book, open at the speeds
      g.fillStyle = "#4a2317"; rr(g, 5, 23, 36, 43, 1.5); g.fill();
      for (const x of [7, 23.4]) { g.fillStyle = lin(g, x, 0, x + 16, 0, [x < 10 ? 0 : 1, "#f3e8ca"], [x < 10 ? 1 : 0, "#c9b88e"]); g.fillRect(x, 24.5, 15.6, 40); }
      g.fillStyle = "rgba(40,45,70,0.55)"; for (let r = 0; r < 15; r++) for (let k = 0; k < 5; k++) g.fillRect(9 + k * 2.7 + (k > 4 ? 2 : 0), 28 + r * 2.4, 1.9, 0.7), g.fillRect(25.4 + k * 2.7, 28 + r * 2.4, 1.9, 0.7);
      g.fillStyle = "#b03a22"; g.fillRect(22, 22, 2, 19);
      book(g, 113, 34, 30, 21, 0.06, "#6b2a20"); book(g, 115, 32, 27, 19, -0.1, "#2c4a5e"); book(g, 114, 31, 28, 18, 0.03, "#5a5a2c");
      break;
    }
    case "multiply": {
      // slide rule, scratch pad
      g.save(); g.translate(8, 14); g.rotate(-0.05); g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0.6, 1.6, 62, 8); g.fillStyle = lin(g, 0, 0, 0, 8, [0, "#f6eed6"], [1, "#d3c49c"]); g.fillRect(0, 0, 62, 8); g.fillStyle = "#e9dcb8"; g.fillRect(0, 2.6, 66, 2.8);
      g.fillStyle = "#3a2c1a"; for (let i = 0; i < 40; i++) { const x = 3 + Math.log10(1 + i * 0.225) * 56; g.fillRect(x, 0.4, 0.35, i % 5 ? 1.2 : 2); g.fillRect(x, 5.6, 0.35, i % 5 ? 1.2 : 2); } g.fillStyle = "rgba(190,215,225,0.55)"; g.fillRect(34, -1, 8, 10); g.strokeStyle = "#a22"; g.lineWidth = 0.4; g.beginPath(); g.moveTo(38, -1); g.lineTo(38, 9); g.stroke(); g.restore();
      paper(g, 8, 32, 25, 32, -0.08, 9, 41); paper(g, 11, 30, 25, 32, 0.05, 11, 43);
      break;
    }
    case "add": {
      // the ledger every height is carried in
      g.fillStyle = "#26322f"; rr(g, 5, 21, 35, 47, 1.5); g.fill(); g.fillStyle = "#f0e5c6"; g.fillRect(7, 23, 31, 43); g.strokeStyle = "rgba(170,60,40,0.55)"; g.lineWidth = 0.5; for (const x of [15, 26]) { g.beginPath(); g.moveTo(x, 23); g.lineTo(x, 66); g.stroke(); }
      g.strokeStyle = "rgba(60,90,120,0.35)"; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(7, 27 + i * 3.3); g.lineTo(38, 27 + i * 3.3); g.stroke(); } g.fillStyle = "rgba(35,40,65,0.65)"; const n = noise(9); for (let i = 0; i < 8; i++) { g.fillRect(9, 25.3 + i * 3.3, 4, 0.9); g.fillRect(17, 25.3 + i * 3.3, 4 + n() * 4, 0.9); g.fillRect(28, 25.3 + i * 3.3, 5 + n() * 4, 0.9); }
      g.fillStyle = rad(g, 124, 44, 9, [0, "#2a3140"], [1, "#0b0d12"]); g.beginPath(); g.arc(125, 45, 6.5, 0, TAU); g.fill(); g.strokeStyle = "rgba(200,220,240,0.6)"; g.lineWidth = 0.9; g.beginPath(); g.arc(125, 45, 6.5, 3.4, 5); g.stroke();
      g.strokeStyle = "#d8c9a4"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(126, 44); g.quadraticCurveTo(136, 36, 143, 25); g.stroke();
      break;
    }
    case "check": {
      // red pencils, stamp and glass
      g.fillStyle = "#1d1512"; rr(g, 6, 26, 26, 17, 2); g.fill(); g.fillStyle = "#8c2417"; rr(g, 8, 28, 22, 13, 1); g.fill();
      g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.arc(20, 57, 7.4, 0, TAU); g.fill(); g.fillStyle = rad(g, 17, 53, 9, [0, "#b07a48"], [1, "#4a2c14"]); g.beginPath(); g.arc(19, 55.6, 6.8, 0, TAU); g.fill();
      g.strokeStyle = "#1a1a1a"; g.lineWidth = 3.4; g.lineCap = "round"; g.beginPath(); g.moveTo(131, 57); g.lineTo(141, 67); g.stroke(); g.fillStyle = "rgba(190,220,230,0.28)"; g.beginPath(); g.arc(124, 49, 9, 0, TAU); g.fill(); g.strokeStyle = brass(g, 115, 40, 18, 18); g.lineWidth = 2; g.stroke();
      for (const [x, a] of [[112, 0.2], [118, 0.35]] as const) { g.save(); g.translate(x, 68); g.rotate(a); g.fillStyle = "#c23a24"; g.fillRect(0, 0, 24, 2); g.fillStyle = "#e8cfa0"; g.fillRect(24, 0, 3, 2); g.restore(); }
    }
  }
  // banker's lamp
  g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.ellipse(76, 17, 21, 7, 0, 0, TAU); g.fill();
  g.fillStyle = brass(g, 70, 8, 10, 10); g.beginPath(); g.arc(75, 13, 5, 0, TAU); g.fill();
  g.fillStyle = lin(g, 0, 7, 0, 19, [0, "#1d5a3a"], [0.35, "#5fc58c"], [0.6, "#2b8054"], [1, "#0f3a24"]); rr(g, 55, 7, 40, 11, 5.5); g.fill(); g.strokeStyle = "rgba(220,255,230,0.55)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(61, 9.6); g.lineTo(88, 9.6); g.stroke();
  g.strokeStyle = "rgba(230,190,110,0.7)"; g.lineWidth = 0.7; rr(g, 55, 7, 40, 11, 5.5); g.stroke();
  return c;
}
export const DESK_PAD = PAD;

/** The Marchant: ten columns of keys and a carriage that runs along the top. */
export function bakeCalculator(): HTMLCanvasElement {
  const [c, g] = canvas(38, 40, BAKE, 4);
  g.save(); g.shadowColor = "rgba(0,0,0,0.7)"; g.shadowBlur = 4 * BAKE; g.shadowOffsetY = 2 * BAKE; g.fillStyle = lin(g, 0, 8, 0, 40, [0, "#4d5552"], [1, "#1d2221"]); rr(g, 0, 8, 38, 32, 3); g.fill(); g.restore();
  g.strokeStyle = "rgba(255,255,255,0.2)"; g.lineWidth = 0.7; rr(g, 0.8, 8.8, 36.4, 30.4, 2.6); g.stroke();
  for (let r = 0; r < 7; r++) for (let k = 0; k < 8; k++) { g.fillStyle = k % 3 === 2 ? "#b8bfb4" : r % 2 ? "#e9e3cf" : "#d2cbb4"; g.beginPath(); g.arc(4.6 + k * 3.5, 13 + r * 3.6, 1.25, 0, TAU); g.fill(); }
  for (let r = 0; r < 4; r++) { g.fillStyle = r ? "#2f6b52" : "#b5402a"; rr(g, 32, 12 + r * 6, 4, 4.6, 0.8); g.fill(); }
  return c;
}

interface Look { skin: string; hair: string; shine: string; shirt: string; fold: string; style: "roll" | "bun" | "visor" | "waves" | "bald" }
const LOOK: Record<PersonId, Look> = {
  ruth: { skin: "#e0b08c", hair: "#6b3a1f", shine: "#a5683c", shirt: "#d8c49a", fold: "#a88f62", style: "roll" },
  edna: { skin: "#e2b897", hair: "#8d877e", shine: "#c9c4ba", shirt: "#5a6b82", fold: "#36445a", style: "bun" },
  walt: { skin: "#dca27c", hair: "#b0572a", shine: "#df8a4e", shirt: "#e6e0d0", fold: "#aaa28e", style: "visor" },
  frances: { skin: "#94603f", hair: "#1e1613", shine: "#4f3b31", shirt: "#2f8580", fold: "#1a5450", style: "waves" },
  harold: { skin: "#dfae8b", hair: "#a7a199", shine: "#d6d1c8", shirt: "#75502f", fold: "#4b3019", style: "bald" },
};

export interface Pose { x: number; y: number; writing: number; sitting: boolean; lift: number }

/** Somebody at work, seen from above and facing the desk. `writing` is the phase of the pencil, 0 at rest. */
export function drawPerson(g: G, id: PersonId, p: Pose) {
  const k = LOOK[id];
  g.save(); g.translate(p.x, p.y); g.scale(1.14 + p.lift * 0.18, 1.14 + p.lift * 0.18);
  g.fillStyle = `rgba(0,0,0,${0.42 - p.lift * 0.15})`; g.beginPath(); g.ellipse(2 + p.lift * 5, 6 + p.lift * 12, 24, 14, 0, 0, TAU); g.fill();
  if (p.sitting) {
    g.fillStyle = "#3d2614"; rr(g, -17, 1, 34, 17, 6); g.fill(); g.strokeStyle = "#7a5230"; g.lineWidth = 2; g.beginPath(); g.arc(0, 4, 16, 0.35, Math.PI - 0.35); g.stroke();
  }
  // arms first, so the shoulders cover them
  const w = p.writing, hand = w ? [9 + Math.sin(w * 1.7) * 7, -30 + Math.sin(w * 9) * 1.3] : p.sitting ? [8, -14] : [13, -6], rest = p.sitting ? [-12, w ? -28 : -14] : [-13, -6];
  const arm = (side: 1 | -1, hx: number, hy: number) => {
    const ex = side * 23, ey = -8;
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = k.fold; g.lineWidth = 9; g.beginPath(); g.moveTo(side * 15, 0); g.quadraticCurveTo(ex, ey, hx + side * 2, hy + 6); g.stroke();
    g.strokeStyle = id === "harold" ? "#e4ddcb" : k.shirt; g.lineWidth = 7; g.beginPath(); g.moveTo(side * 15, 0); g.quadraticCurveTo(ex, ey, hx + side * 2, hy + 6); g.stroke();
    g.fillStyle = k.skin; g.beginPath(); g.ellipse(hx, hy + 1, 3.6, 4.4, side * 0.3, 0, TAU); g.fill();
  };
  arm(-1, rest[0], rest[1]); arm(1, hand[0], hand[1]);
  if (w) { g.strokeStyle = "#e0b23c"; g.lineWidth = 1.7; g.beginPath(); g.moveTo(hand[0] - 1, hand[1] - 2); g.lineTo(hand[0] + 7, hand[1] + 7); g.stroke(); g.strokeStyle = "#222"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(hand[0] - 2.4, hand[1] - 3.4); g.lineTo(hand[0] - 1, hand[1] - 2); g.stroke(); }
  g.fillStyle = lin(g, -20, -6, 20, 10, [0, k.shirt], [1, k.fold]); g.beginPath(); g.ellipse(0, 2, 20.5, 10.5, 0, 0, TAU); g.fill();
  if (id === "walt") { g.strokeStyle = "#7a2c1c"; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 8, -6); g.lineTo(s * 7, 12); g.stroke(); } }
  if (id === "harold") { g.fillStyle = "#e9e2d0"; g.beginPath(); g.ellipse(0, -5, 7, 4, 0, 0, TAU); g.fill(); }
  if (id === "ruth" || id === "frances") { g.strokeStyle = "rgba(255,250,235,0.75)"; g.lineWidth = 2; g.beginPath(); g.arc(0, -3, 9.6, 0.5, Math.PI - 0.5); g.stroke(); }
  // head
  const nod = w ? Math.sin(w * 1.3) * 0.7 : 0;
  g.translate(nod, -4);
  g.fillStyle = "rgba(0,0,0,0.3)"; g.beginPath(); g.arc(0.6, 2, 10.4, 0, TAU); g.fill();
  g.fillStyle = k.skin; g.beginPath(); g.ellipse(0, -2, 8.6, 9.8, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0, -11.6, 1.7, 1.6, 0, 0, TAU); g.fill();
  const hair = rad(g, -3, -4, 14, [0, k.shine], [0.6, k.hair], [1, k.hair]);
  g.fillStyle = hair;
  switch (k.style) {
    case "roll": g.beginPath(); g.ellipse(0, 0.6, 10, 9.6, 0, 0, TAU); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 5.6, -6, 5, 3.6, s * 0.5, 0, TAU); g.fill(); g.strokeStyle = k.shine; g.lineWidth = 0.8; g.beginPath(); g.arc(s * 5.6, -6, 2.2, 0, 4.6); g.stroke(); } break;
    case "bun": g.beginPath(); g.ellipse(0, 0, 9.7, 9.8, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(0, 8.4, 5.2, 0, TAU); g.fill(); g.strokeStyle = k.shine; g.lineWidth = 0.8; g.beginPath(); g.arc(0, 8.4, 3, 0.4, 5); g.stroke(); g.strokeStyle = "#caa24e"; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-8.8, -7.4); g.lineTo(8.8, -7.4); g.stroke(); break;
    case "visor": g.beginPath(); g.ellipse(0, 0.4, 9.6, 9.4, 0, 0, TAU); g.fill(); g.fillStyle = "rgba(30,110,70,0.88)"; g.beginPath(); g.ellipse(0, -8, 11.4, 6.4, 0, Math.PI, TAU); g.quadraticCurveTo(0, -4.6, -11.4, -8); g.fill(); g.strokeStyle = "#1c1410"; g.lineWidth = 1.8; g.beginPath(); g.arc(0, 0, 9.6, 3.6, 5.8); g.stroke(); g.strokeStyle = "rgba(200,255,220,0.5)"; g.lineWidth = 0.8; g.beginPath(); g.arc(0, -7.4, 8, 3.8, 5.2); g.stroke(); break;
    case "waves": g.beginPath(); g.ellipse(0, 1.6, 11, 10.8, 0, 0, TAU); g.fill(); for (const [x, y] of [[-8.6, 6.4], [-3.4, 10.4], [3.4, 10.4], [8.6, 6.4], [-9.8, -1], [9.8, -1]]) { g.beginPath(); g.arc(x, y, 3.7, 0, TAU); g.fill(); } g.strokeStyle = k.shine; g.lineWidth = 0.8; for (const r of [4, 7]) { g.beginPath(); g.arc(-1, 1, r, 3.4, 5.4); g.stroke(); } break;
    case "bald": g.beginPath(); g.ellipse(0, 1, 9.9, 9.6, 0, 0, TAU); g.fill(); g.fillStyle = rad(g, -2.6, -5, 9, [0, "#f6d6bb"], [1, k.skin]); g.beginPath(); g.ellipse(0, -2.4, 6.8, 7.8, 0, 0, TAU); g.fill();
  }
  g.restore();
}

/** One row of the table on its own sheet. More is written on it after every desk. */
export function drawSheet(g: G, x: number, y: number, a: number, label: string, stage: number, mark: "none" | "ok" | "back", scale = 1) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(scale, scale);
  g.fillStyle = "rgba(0,0,0,0.38)"; g.fillRect(-8.4, -10, 18.6, 23);
  g.fillStyle = mark === "back" ? "#f6d3c2" : "#f3e9cd"; g.fillRect(-9.5, -11.5, 19, 23);
  g.fillStyle = "rgba(60,44,20,0.18)"; g.fillRect(-9.5, 10.4, 19, 1.1);
  g.fillStyle = "#3a2c18"; g.font = "700 7px 'Chakra Petch', sans-serif"; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillText(label, -7.6, -4.6);
  g.lineWidth = 1; g.lineCap = "butt";
  for (let i = 0; i < 3; i++) { g.strokeStyle = i < stage ? "rgba(32,60,110,0.85)" : "rgba(60,44,20,0.2)"; g.beginPath(); g.moveTo(-7, -0.6 + i * 3.8); g.lineTo(i < stage ? 6.6 - ((i * 2.3) % 4) : 7, -0.6 + i * 3.8); g.stroke(); }
  if (mark === "ok") { g.strokeStyle = "#2a7a44"; g.lineWidth = 1.8; g.lineCap = "round"; g.beginPath(); g.moveTo(1.6, -6.6); g.lineTo(3.8, -4.4); g.lineTo(7.8, -9.4); g.stroke(); }
  if (mark === "back") { g.strokeStyle = "#c22a18"; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, 3, 8.4, 5.6, -0.2, 0.3, TAU + 0.1); g.stroke(); }
  g.restore();
}

/** Wooden tray where sheets wait for a desk. */
export function bakeTray(): HTMLCanvasElement {
  const [c, g] = canvas(32, 38, BAKE, 6);
  g.save(); g.shadowColor = "rgba(0,0,0,0.75)"; g.shadowBlur = 5 * BAKE; g.shadowOffsetY = 3 * BAKE; g.fillStyle = "#3a2413"; rr(g, 0, 0, 32, 38, 2); g.fill(); g.restore();
  g.save(); rr(g, 0, 0, 32, 38, 2); g.clip(); wood(g, 0, 0, 32, 38, 77, "#94683f", "#5e3d22"); g.restore();
  g.fillStyle = "#20130a"; g.fillRect(3, 3, 26, 32); g.fillStyle = "rgba(255,215,160,0.25)"; g.fillRect(3, 34.4, 26, 0.8); g.fillStyle = brass(g, 10, 0, 12, 3); g.fillRect(10, 0.4, 12, 2.2);
  return c;
}

export function bakeBench(w: number): HTMLCanvasElement {
  const [c, g] = canvas(w, 30, BAKE - 1, 8);
  g.save(); g.shadowColor = "rgba(0,0,0,0.75)"; g.shadowBlur = 12; g.shadowOffsetY = 8; g.fillStyle = "#2a180c"; rr(g, 0, 0, w, 30, 3); g.fill(); g.restore();
  for (let i = 0; i < 3; i++) { g.save(); rr(g, 0, i * 10, w, 9, 1.5); g.clip(); wood(g, 0, i * 10, w, 9, 300 + i, "#8a5f3a", "#5c3b20"); g.restore(); }
  for (const x of [12, w / 2, w - 12]) { g.fillStyle = "#1c1410"; g.fillRect(x - 2.5, -1, 5, 32); }
  return c;
}
