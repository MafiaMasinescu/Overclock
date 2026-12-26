import type { ArtAnchors } from "./art";
import { BAKE, categoryColor, knob, lin, noise, rad, recess, rr, TAU, type G } from "./paint";

// Machines of the 1950s: enamel in soft colours, chrome instead of brass, and instead of glowing glass the small cold
// cans of the first transistors.

const ENAMEL: Record<string, [string, string]> = {
  compute: ["#5d918c", "#274c4c"], control: ["#c29d4c", "#6d5122"], memory: ["#8f7ca3", "#473a59"], io: ["#829d79", "#40543b"], cooling: ["#c3ccc4", "#7e8b84"], power: ["#b5764c", "#633a20"],
};
const CODES: Record<string, string> = {
  "magnetic-drum": "DRUM", "germanium-board": "GE", "transistor-sequencer": "SEQ", "tape-unit": "TAPE", partition: "", "junction-processor": "JUNCTION", "core-memory": "CORE", "silicon-processor": "SILICON",
};
const chrome = (g: G, x: number, y: number, w: number, h: number) => lin(g, x, y, x + w, y + h, [0, "#f7fbfb"], [0.3, "#a9b7ba"], [0.5, "#5c696d"], [0.7, "#d5dfe1"], [1, "#77868a"]);

export function cabinet50(g: G, W: number, H: number, cat: string, id: string) {
  const [hi, lo] = ENAMEL[cat], p = 2.5, code = CODES[id] ?? "";
  g.save(); g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 9 * BAKE; g.shadowOffsetY = 5 * BAKE; g.fillStyle = lin(g, 0, p, 0, H - p, [0, hi], [1, lo]); rr(g, p, p, W - p * 2, H - p * 2, 7); g.fill(); g.restore();
  // hammered paint
  const n = noise(W * 5 + H * 11 + id.length);
  g.save(); rr(g, p, p, W - p * 2, H - p * 2, 7); g.clip();
  for (let i = 0; i < W * H * 0.045; i++) { g.fillStyle = n() > 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.09)"; g.beginPath(); g.arc(p + n() * (W - p * 2), p + n() * (H - p * 2), 0.5 + n() * 0.7, 0, TAU); g.fill(); }
  g.fillStyle = "rgba(255,255,255,0.13)"; g.fillRect(p, p, W, 3); g.restore();
  g.strokeStyle = chrome(g, 0, 0, W, H); g.lineWidth = 2; rr(g, p + 1, p + 1, W - p * 2 - 2, H - p * 2 - 2, 6.2); g.stroke();
  g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 0.7; rr(g, p + 2.5, p + 2.5, W - p * 2 - 5, H - p * 2 - 5, 4.8); g.stroke();
  if (!code) return;
  g.font = "700 5.8px 'Chakra Petch', sans-serif";
  const tw = g.measureText(code).width + 6, x = W / 2 - tw / 2 + 3, y = H - p - 9.6, col = "#" + categoryColor(cat).toString(16).padStart(6, "0");
  g.fillStyle = "#f3ead2"; rr(g, x, y, tw, 7, 3.5); g.fill(); g.fillStyle = "#2a2a24"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(code, x + tw / 2, y + 3.8);
  g.fillStyle = rad(g, x - 5, y + 3.2, 2.8, [0, "#ffffff"], [0.35, col], [1, "#10201c"]); g.beginPath(); g.arc(x - 5, y + 3.5, 2.1, 0, TAU); g.fill();
}

/** A transistor in its metal can, seen from above, with three legs. */
function can(g: G, x: number, y: number, r: number, tint = "#dfe6e6") {
  g.strokeStyle = "rgba(235,215,160,0.8)"; g.lineWidth = r * 0.16; for (const a of [0.5, 2.1, 3.7]) { g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); g.lineTo(x + Math.cos(a) * r * 1.75, y + Math.sin(a) * r * 1.75); g.stroke(); }
  g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.arc(x + r * 0.15, y + r * 0.3, r * 1.06, 0, TAU); g.fill();
  g.fillStyle = rad(g, x - r * 0.35, y - r * 0.4, r * 1.7, [0, "#ffffff"], [0.35, tint], [1, "#59676a"]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = "rgba(40,50,52,0.55)"; g.lineWidth = r * 0.12; g.beginPath(); g.arc(x, y, r * 0.66, 0, TAU); g.stroke();
}
function resistor(g: G, x: number, y: number, up: boolean, seed: number) {
  const n = noise(seed + 3), cols = ["#a8322a", "#d98a2b", "#e8cf5a", "#3f7a4a", "#3a5a96", "#7a4a96", "#26201c"];
  g.save(); g.translate(x, y); if (up) g.rotate(Math.PI / 2);
  g.strokeStyle = "rgba(230,215,170,0.8)"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-5.4, 0); g.lineTo(5.4, 0); g.stroke();
  g.fillStyle = "#cfa878"; rr(g, -3.4, -1.3, 6.8, 2.6, 1.1); g.fill(); for (let k = 0; k < 3; k++) { g.fillStyle = cols[Math.floor(n() * cols.length)]; g.fillRect(-2.2 + k * 1.7, -1.3, 0.8, 2.6); }
  g.restore();
}
/** Printed or hand-wired board. */
function board(g: G, x: number, y: number, w: number, h: number, base: string, seed: number) {
  g.fillStyle = base; rr(g, x, y, w, h, 2); g.fill();
  const n = noise(seed);
  g.lineWidth = 0.7; for (let i = 0; i < (w * h) / 70; i++) { let a = x + 2 + n() * (w - 4), b = y + 2 + n() * (h - 4); g.strokeStyle = `rgba(240,205,130,${0.25 + n() * 0.3})`; g.beginPath(); g.moveTo(a, b); for (let k = 0; k < 3; k++) { if (k % 2) a = Math.max(x + 2, Math.min(x + w - 2, a + (n() - 0.5) * 22)); else b = Math.max(y + 2, Math.min(y + h - 2, b + (n() - 0.5) * 22)); g.lineTo(a, b); } g.stroke(); }
  g.strokeStyle = "rgba(0,0,0,0.5)"; g.lineWidth = 0.8; rr(g, x, y, w, h, 2); g.stroke();
}

interface Kit { g: G; W: number; H: number; a: ArtAnchors }
export const PARTS_50: Record<string, (k: Kit) => void> = {
  "magnetic-drum": ({ g, W, H, a }) => {
    const cx = W / 2, cy = H / 2 - 4, r = 31;
    g.fillStyle = chrome(g, cx - r, cy - r, r * 2, r * 2); g.beginPath(); g.arc(cx, cy, r + 2.6, 0, TAU); g.fill();
    const s = g.createConicGradient(0.6, cx, cy); ["#4a2817", "#a9643b", "#4c2a18", "#381c10", "#b9724a", "#4a2817"].forEach((k, i) => s.addColorStop(i / 5, k)); g.fillStyle = s; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    for (let q = 9; q < r; q += 1.7) { g.strokeStyle = q % 3 < 1.5 ? "rgba(255,210,165,0.13)" : "rgba(0,0,0,0.22)"; g.lineWidth = 0.6; g.beginPath(); g.arc(cx, cy, q, 0, TAU); g.stroke(); }
    g.fillStyle = rad(g, cx - 2, cy - 3, 9, [0, "#f5f8f8"], [0.5, "#9aa8ab"], [1, "#3f4c4f"]); g.beginPath(); g.arc(cx, cy, 7, 0, TAU); g.fill();
    // reading heads along the rim
    for (let k = 0; k < 5; k++) { const q = -0.5 + k * 0.32; g.save(); g.translate(cx, cy); g.rotate(q); g.fillStyle = "#20302f"; rr(g, r - 4, -1.7, 9, 3.4, 0.8); g.fill(); g.fillStyle = "#e7c46a"; g.fillRect(r - 4, -0.7, 2.2, 1.4); g.restore(); }
    a.drum = { x: cx, y: cy, r }; a.lamps.push({ x: 11, y: H - 11 }, { x: W - 11, y: H - 11 });
  },
  "germanium-board": ({ g, W, H, a }) => {
    recess(g, 7, 7, W - 14, H - 22, 3, "#0e1615"); board(g, 9, 9, W - 18, H - 26, "#5b4326", 51);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) { can(g, 15.6 + c * 12.8, 16 + r * 11.6, 3.1); if ((r + c) % 2) resistor(g, 15.6 + c * 12.8, 21.9 + r * 11.6, false, r * 7 + c); }
    for (let r = 0; r < 4; r++) a.lamps.push({ x: W / 2, y: 21.8 + r * 11.6 });
  },
  "transistor-sequencer": ({ g, W, H, a }) => {
    const cx = W / 2, cy = H / 2 - 3.5;
    g.fillStyle = "#1a201d"; g.beginPath(); g.arc(cx, cy, 13, 0, TAU); g.fill(); g.strokeStyle = chrome(g, 8, 6, 28, 28); g.lineWidth = 1.4; g.stroke();
    for (let k = 0; k < 10; k++) { const q = (k / 10) * TAU - TAU / 4, x = cx + Math.cos(q) * 9.8, y = cy + Math.sin(q) * 9.8; g.fillStyle = "#4a2a12"; g.beginPath(); g.arc(x, y, 1.4, 0, TAU); g.fill(); a.steps.push({ x, y }); }
    knob(g, cx, cy, 5, -0.8);
  },
  "tape-unit": ({ g, W, H, a }) => {
    recess(g, 7, 7, W - 14, H - 22, 3, "#101a17");
    g.fillStyle = "rgba(190,215,210,0.10)"; g.fillRect(8, 8, W - 16, H - 24);
    for (const y of [22, 52]) { const x = W / 2, r = 12; g.fillStyle = "#2a1710"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); for (let q = 6; q < r; q += 1) { g.strokeStyle = "rgba(190,120,80,0.22)"; g.lineWidth = 0.5; g.beginPath(); g.arc(x, y, q, 0, TAU); g.stroke(); } a.reels.push({ x, y, r }); }
    // the tape runs through the heads between them
    g.strokeStyle = "#8a5232"; g.lineWidth = 1; g.beginPath(); g.moveTo(10.5, 24); g.lineTo(10.5, 50); g.moveTo(W - 10.5, 24); g.lineTo(W - 10.5, 50); g.stroke(); g.fillStyle = chrome(g, 8, 35, 6, 5); rr(g, 8.4, 34.6, 4.4, 5, 1); g.fill(); rr(g, W - 12.8, 34.6, 4.4, 5, 1); g.fill();
    a.lamps.push({ x: 11, y: 70 }, { x: 17, y: 70 });
  },
  partition: ({ g, W, H }) => {
    g.save(); rr(g, 5, 5, W - 10, H - 10, 4); g.clip(); g.fillStyle = lin(g, 0, 0, 0, H, [0, "#f1ead6"], [1, "#bdb498"]); g.fillRect(0, 0, W, H);
    g.lineWidth = 0.9; for (let k = -W; k < W; k += 11) { g.strokeStyle = "rgba(90,80,55,0.34)"; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + H, H); g.moveTo(k + H, 0); g.lineTo(k, H); g.stroke(); g.strokeStyle = "rgba(255,255,255,0.5)"; g.beginPath(); g.moveTo(k + 0.9, 0); g.lineTo(k + H + 0.9, H); g.stroke(); }
    for (let y = 5.5; y < H; y += 11) for (let x = 5.5 + ((y / 11) % 2 ? 0 : 0); x < W; x += 11) { g.fillStyle = "rgba(80,70,45,0.6)"; g.beginPath(); g.arc(x, y, 0.8, 0, TAU); g.fill(); }
    g.restore();
  },
  "junction-processor": ({ g, W, H, a }) => {
    // cooling fins above, two boards below
    for (let k = 0; k < 19; k++) { const x = 9 + k * 3.75; g.fillStyle = lin(g, x, 0, x + 2.6, 0, [0, "#e9f0f0"], [0.5, "#94a3a6"], [1, "#465256"]); g.fillRect(x, 8, 2.5, 15); }
    g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(8, 23, W - 16, 1.4);
    recess(g, 7, 27, W - 14, H - 42, 3, "#0d1716"); board(g, 9, 29, W - 18, H - 46, "#1f5a49", 88);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { const x = 16 + c * 11.2, y = 36.5 + r * 12.4; if ((r * 6 + c) % 5 === 3) { resistor(g, x, y, c % 2 === 0, r * 9 + c); continue; } can(g, x, y, 3.8, c % 3 ? "#dfe6e6" : "#e8cf96"); }
    for (let c = 0; c < 5; c++) a.lamps.push({ x: 21.6 + c * 11.2, y: 42.6 }, { x: 21.6 + c * 11.2, y: 55 });
  },
  "core-memory": ({ g, W, H, a }) => {
    recess(g, 7, 7, W - 14, H - 22, 3, "#0b0d14");
    g.strokeStyle = chrome(g, 7, 7, W - 14, H - 22); g.lineWidth = 1; rr(g, 8, 8, W - 16, H - 24, 2.4); g.stroke();
    const x0 = 11.4, y0 = 12.4, d = 3.55, cols = 7, rows = 16;
    g.lineWidth = 0.45; for (let x = 0; x < cols; x++) { g.strokeStyle = x % 2 ? "rgba(230,120,80,0.75)" : "rgba(225,190,90,0.75)"; g.beginPath(); g.moveTo(x0 + x * d, 8.6); g.lineTo(x0 + x * d, H - 16.4); g.stroke(); }
    for (let y = 0; y < rows; y++) { g.strokeStyle = y % 2 ? "rgba(90,170,220,0.7)" : "rgba(110,200,150,0.65)"; g.beginPath(); g.moveTo(8.6, y0 + y * d); g.lineTo(W - 8.6, y0 + y * d); g.stroke(); }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.save(); g.translate(x0 + x * d, y0 + y * d); g.rotate((x + y) % 2 ? 0.78 : -0.78); g.strokeStyle = "#15120f"; g.lineWidth = 1.35; g.beginPath(); g.ellipse(0, 0, 1.3, 0.75, 0, 0, TAU); g.stroke(); g.strokeStyle = "rgba(190,180,165,0.55)"; g.lineWidth = 0.3; g.stroke(); g.restore(); }
    a.cores.push({ x: x0, y: y0, d, cols, rows }); a.lamps.push({ x: 11, y: H - 11 });
  },
  "silicon-processor": ({ g, W, H, a }) => {
    recess(g, 7, 7, W - 14, H - 22, 3, "#0a1016"); board(g, 9, 9, W - 18, H - 26, "#173a4e", 140);
    // big flat silicon parts on a black heat spreader, gold rims
    for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) {
      const x = 13 + c * 27, y = 13 + r * 25; g.fillStyle = "#11151a"; rr(g, x, y, 24, 21, 2); g.fill(); g.strokeStyle = "rgba(235,200,110,0.85)"; g.lineWidth = 0.8; g.stroke();
      const s = g.createLinearGradient(x + 5, y + 3, x + 19, y + 18); s.addColorStop(0, "#c9d9ee"); s.addColorStop(0.3, "#5d7698"); s.addColorStop(0.5, "#b9a3d6"); s.addColorStop(0.7, "#3f5878"); s.addColorStop(1, "#93b6c9"); g.fillStyle = s; g.fillRect(x + 6, y + 4, 12, 13);
      g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 0.4; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + 6 + k * 3, y + 4); g.lineTo(x + 6 + k * 3, y + 17); g.moveTo(x + 6, y + 4 + k * 3.25); g.lineTo(x + 18, y + 4 + k * 3.25); g.stroke(); }
      for (let k = 0; k < 3; k++) { g.strokeStyle = "rgba(245,215,130,0.9)"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x + 6, y + 6 + k * 4.4); g.lineTo(x + 1.4, y + 6 + k * 4.4); g.moveTo(x + 18, y + 6 + k * 4.4); g.lineTo(x + 22.6, y + 6 + k * 4.4); g.stroke(); }
      a.lamps.push({ x: x + 12, y: y + 10.5 });
    }
    for (let k = 0; k < 9; k++) a.steps.push({ x: W - 58 + k * 5.4, y: H - 10.6 });
  },
};
