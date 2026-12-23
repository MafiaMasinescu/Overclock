import type { Look } from "../look";
import { BAKE, lin, noise, rad, recess, rr, TAU, type G } from "../paint";

// 1958 to 1971: sheet steel in two blues, brushed aluminium, dark glass, and everything magnetic turning behind it.

const STEEL: Record<string, [string, string, string]> = {
  power: ["#6d7a80", "#46525a", "#e8a23a"], compute: ["#3f7484", "#234a58", "#7fe0ff"], control: ["#8b979b", "#5a676d", "#ffcf6b"],
  memory: ["#5b6494", "#383f66", "#c3b2ff"], io: ["#7d8f95", "#4b5b62", "#8dffb8"], cooling: ["#9fb0b6", "#64757c", "#a8e4ff"],
};
const CODES: Record<string, string> = {
  "regulated-supply": "60 CYCLE", "bus-duct": "", "discrete-processor": "CPU 58", "integrated-processor": "CPU 64", "batch-console": "", "core-memory": "CORE 32K",
  "magnetic-drum": "DRUM", "io-channel": "CH", "tape-drive": "TAPE", "disk-file": "DISK", "terminal": "", "chilled-air": "AIR",
};

export const alu = (g: G, x: number, y: number, w: number, h: number) => lin(g, x, y, x + w, y + h, [0, "#f4f8f9"], [0.3, "#a9b6bb"], [0.55, "#76848a"], [0.8, "#cfd9dc"], [1, "#6b787d"]);

function cabinet(g: G, W: number, H: number, cat: string, code: string) {
  const [hi, lo, jewel] = STEEL[cat], p = 2.5;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.7)"; g.shadowBlur = 8 * BAKE; g.shadowOffsetY = 4.5 * BAKE;
  g.fillStyle = lin(g, 0, p, 0, H - p, [0, hi], [0.55, lo], [1, "#1c262b"]); rr(g, p, p, W - p * 2, H - p * 2, 3); g.fill();
  g.restore();
  // rolled steel: a soft sheen across, seams between the panels, a dark kick plate
  g.save(); rr(g, p, p, W - p * 2, H - p * 2, 3); g.clip();
  g.fillStyle = lin(g, 0, 0, W, H * 0.7, [0, "rgba(255,255,255,0.16)"], [0.35, "rgba(255,255,255,0.02)"], [0.6, "rgba(255,255,255,0.10)"], [1, "rgba(0,0,0,0.12)"]); g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(8,14,18,0.55)"; g.fillRect(p, H - p - 4, W - p * 2, 4);
  g.restore();
  g.strokeStyle = alu(g, 0, 0, W, H); g.lineWidth = 1.7; rr(g, p + 0.8, p + 0.8, W - p * 2 - 1.6, H - p * 2 - 1.6, 2.6); g.stroke();
  g.strokeStyle = "rgba(0,0,0,0.5)"; g.lineWidth = 0.7; rr(g, p + 2.2, p + 2.2, W - p * 2 - 4.4, H - p * 2 - 4.4, 1.8); g.stroke();
  if (code) {
    g.font = "700 5.2px 'Chakra Petch', sans-serif"; g.textAlign = "left"; g.textBaseline = "middle";
    const tw = g.measureText(code).width, x = W / 2 - tw / 2, y = H - p - 9;
    g.fillStyle = "#10191d"; rr(g, x - 8, y - 3.4, tw + 12, 7, 1); g.fill();
    g.fillStyle = jewel; g.fillRect(x - 6, y - 1.8, 2.6, 3.6);
    g.fillStyle = "#e9f1f3"; g.fillText(code, x, y + 0.4);
  }
}

/** A pane of dark glass with whatever is behind it already painted. */
function pane(g: G, x: number, y: number, w: number, h: number) {
  g.save(); rr(g, x, y, w, h, 2); g.clip();
  g.fillStyle = lin(g, x, y, x + w * 0.8, y + h, [0, "rgba(200,235,255,0.20)"], [0.28, "rgba(200,235,255,0.04)"], [0.3, "rgba(200,235,255,0.13)"], [0.46, "rgba(200,235,255,0.02)"], [1, "rgba(200,235,255,0)"]); g.fillRect(x, y, w, h);
  g.restore();
  g.strokeStyle = alu(g, x, y, w, h); g.lineWidth = 1.2; rr(g, x, y, w, h, 2); g.stroke();
}

/** A circuit card seen on edge: green board, transistor cans, a neon at the top. */
function card(g: G, x: number, y: number, w: number, h: number) {
  g.fillStyle = lin(g, x, 0, x + w, 0, [0, "#1c5a3c"], [0.5, "#2f8a5c"], [1, "#123c28"]); rr(g, x, y, w, h, 0.8); g.fill();
  g.fillStyle = "#d8b45c"; g.fillRect(x + w * 0.12, y + h - 1.6, w * 0.76, 1.6);
  for (let k = 0; k < 4; k++) { const cy = y + h * (0.32 + k * 0.17), r = Math.min(w * 0.3, 1.5); g.fillStyle = rad(g, x + w / 2 - 0.4, cy - 0.4, r * 1.6, [0, "#ffffff"], [0.5, "#b9c4c8"], [1, "#4c575c"]); g.beginPath(); g.arc(x + w / 2, cy, r, 0, TAU); g.fill(); }
  g.fillStyle = "#4a1c10"; g.beginPath(); g.arc(x + w / 2, y + h * 0.13, Math.min(1.1, w * 0.26), 0, TAU); g.fill();
}
function cardLit(g: G, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + h * 0.13;
  g.fillStyle = rad(g, cx, cy, 7, [0, "rgba(255,190,120,0.75)"], [0.25, "rgba(255,130,60,0.28)"], [1, "rgba(255,110,40,0)"]); g.fillRect(cx - 7, cy - 7, 14, 14);
  g.fillStyle = "#fff0d8"; g.beginPath(); g.arc(cx, cy, 0.9, 0, TAU); g.fill();
}

const button = (g: G, x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = "rgba(0,0,0,0.5)"; rr(g, x, y + 0.7, w, h, 0.8); g.fill(); g.fillStyle = c; rr(g, x, y, w, h, 0.8); g.fill(); g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(x + 0.4, y + 0.3, w - 0.8, h * 0.3); };
const meter = (g: G, cx: number, cy: number, r: number) => {
  g.fillStyle = "#0d1417"; rr(g, cx - r - 1.6, cy - r - 1.2, r * 2 + 3.2, r * 1.7 + 2.4, 1.4); g.fill();
  g.fillStyle = lin(g, 0, cy - r, 0, cy + r * 0.6, [0, "#fdfbf0"], [1, "#d9d6c2"]); rr(g, cx - r, cy - r + 0.4, r * 2, r * 1.6, 0.8); g.fill();
  g.strokeStyle = "#20292d"; g.lineWidth = 0.5; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.18 + i * 0.08), k = i % 4 ? 0.9 : 0.8; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * k, cy + r * 0.45 + Math.sin(a) * r * k * 1.15); g.lineTo(cx + Math.cos(a) * r, cy + r * 0.45 + Math.sin(a) * r * 1.15); g.stroke(); }
  g.fillStyle = "#c63a2a"; g.fillRect(cx + r * 0.3, cy - r * 0.42, r * 0.5, 0.9);
};
function reel(g: G, cx: number, cy: number, r: number) {
  g.fillStyle = "rgba(0,0,0,0.55)"; g.beginPath(); g.arc(cx, cy + 0.8, r + 1, 0, TAU); g.fill();
  g.fillStyle = rad(g, cx, cy, r, [0, "#1a1512"], [0.62, "#241b16"], [1, "#0e0b0a"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
}

export const MAINFRAME_LOOK: Look = {
  cabinet: (g, W, H, def) => cabinet(g, W, H, def.category, CODES[def.id] ?? ""),
  bulb: [card, cardLit],
  glow: 0x9fdcff,
  lamp: { power: 0xffc26a, compute: 0xffb27a, control: 0xffe2a0, memory: 0xc9b8ff, io: 0x9dffc4, cooling: 0xa8e4ff },
  parts: {
    "regulated-supply": ({ g, W, H, x0, y0, w, a }) => {
      // transformer behind louvres, two meters, a breaker handle
      recess(g, x0, y0 + 24, w - 19, 34, 2, "#11181b");
      for (let k = 0; k < 8; k++) { const y = y0 + 26 + k * 4; g.fillStyle = lin(g, 0, y, 0, y + 3.2, [0, "#9aa7ac"], [0.4, "#5f6d73"], [1, "#1b2327"]); rr(g, x0 + 2, y, w - 23, 2.9, 0.6); g.fill(); }
      for (let i = 0; i < 2; i++) { const cx = x0 + 13 + i * 27; meter(g, cx, y0 + 11, 10); a.meters.push({ x: cx, y: y0 + 15.6, r: 10 }); }
      recess(g, W - 24, y0, 16, 58, 2, "#161d20");
      g.fillStyle = "#e9eef0"; g.font = "700 4px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.fillText("ON", W - 16, y0 + 6); g.fillText("OFF", W - 16, y0 + 54);
      g.fillStyle = lin(g, W - 19, 0, W - 13, 0, [0, "#6a777c"], [0.5, "#e6eef0"], [1, "#59666b"]); rr(g, W - 18, y0 + 12, 4, 30, 1.5); g.fill();
      g.fillStyle = lin(g, 0, y0 + 9, 0, y0 + 19, [0, "#ff6a4a"], [1, "#8f1f10"]); rr(g, W - 21.5, y0 + 9.5, 11, 9, 2.4); g.fill(); g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(W - 20, y0 + 10.6, 8, 1.4);
      a.lamps.push({ x: 13, y: H - 11.5 }, { x: W - 13, y: H - 11.5 });
    },
    "bus-duct": ({ g, W, H, x0, y0, w, h, a }) => {
      recess(g, x0, y0, w, h, 2, "#141b1e");
      for (let k = 0; k < 3; k++) { const y = y0 + 3.5 + k * 8; g.fillStyle = lin(g, 0, y, 0, y + 5, [0, "#ffd9a8"], [0.35, "#d08444"], [1, "#5c2e10"]); g.fillRect(x0 + 1, y, w - 2, 4.4); for (const x of [x0 + 6, x0 + w - 6]) { g.fillStyle = "#dfe7ea"; g.beginPath(); g.arc(x, y + 2.2, 1.5, 0, TAU); g.fill(); g.strokeStyle = "#39454a"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x - 1, y + 2.2); g.lineTo(x + 1, y + 2.2); g.stroke(); } }
      a.lamps.push({ x: W / 2, y: H - 10 });
    },
    "discrete-processor": ({ g, x0, y0, w, h, a, bank }) => {
      bank(x0, y0, w, 45, 12, 2); pane(g, x0, y0, w, 45);
      recess(g, x0, y0 + 48, w, h - 57, 1.5, "#0d1417");
      for (let c = 0; c < 16; c++) { const x = x0 + 4 + c * 4.27 + Math.floor(c / 4) * 0.0; g.fillStyle = "#3a2214"; g.beginPath(); g.arc(x, y0 + 55, 1.35, 0, TAU); g.fill(); a.lamps.push({ x, y: y0 + 55 }); }
    },
    "integrated-processor": ({ g, x0, y0, w, h, a }) => {
      // rows of flat packs on blue boards; the logic of a whole cabinet in one drawer
      recess(g, x0, y0, w, 47, 2, "#071017");
      const n = noise(64);
      for (let b = 0; b < 3; b++) {
        const y = y0 + 2.5 + b * 14.6; g.fillStyle = lin(g, 0, y, 0, y + 13, [0, "#1f5fa0"], [1, "#123a68"]); rr(g, x0 + 2, y, w - 4, 13, 1); g.fill();
        g.strokeStyle = "rgba(150,205,255,0.35)"; g.lineWidth = 0.4; for (let k = 0; k < 9; k++) { const ty = y + 1 + n() * 11, tx = x0 + 4 + n() * 40; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + 8 + n() * 16, ty); g.lineTo(tx + 10 + n() * 18, y + 1 + n() * 11); g.stroke(); }
        for (let c = 0; c < 9; c++) for (let r = 0; r < 2; r++) { const x = x0 + 5 + c * 7.2, cy = y + 1.8 + r * 5.6; g.fillStyle = "#e6c878"; for (let q = 0; q < 4; q++) g.fillRect(x + 0.4 + q * 1.25, cy - 0.7, 0.55, 5.4); g.fillStyle = lin(g, 0, cy, 0, cy + 4, [0, "#3a4146"], [1, "#0b0e10"]); g.fillRect(x, cy, 5, 4); g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(x + 0.5, cy + 0.5, 1, 0.5); }
      }
      pane(g, x0, y0, w, 47);
      recess(g, x0, y0 + 50, w, h - 59, 1.5, "#0d1417");
      for (let r = 0; r < 2; r++) for (let c = 0; c < 18; c++) { const x = x0 + 4 + c * 3.78, y = y0 + 53.4 + r * 5; g.fillStyle = "#17323c"; g.beginPath(); g.arc(x, y, 1.1, 0, TAU); g.fill(); a.lamps.push({ x, y }); }
    },
    "batch-console": ({ g, W, x0, y0, w, h, a }) => {
      // a sloped desk: register lights, coloured keys, a typewriter's sheet
      g.fillStyle = lin(g, 0, y0 - 2, 0, y0 + h + 3, [0, "#dfe6e8"], [0.45, "#aab6ba"], [1, "#6c797e"]); rr(g, x0 - 2, y0 - 2, w + 4, h + 4, 2); g.fill();
      recess(g, x0, y0, w - 20, 14, 1.5, "#0b1215");
      for (let r = 0; r < 3; r++) for (let c = 0; c < 13; c++) { const x = x0 + 3.4 + c * 3.75, y = y0 + 3 + r * 4; g.fillStyle = "#33240f"; g.beginPath(); g.arc(x, y, 1, 0, TAU); g.fill(); a.lamps.push({ x, y }); }
      const keys = ["#d8dfe1", "#d8dfe1", "#5aa6c8", "#5aa6c8", "#e0b64a", "#d8dfe1", "#d8dfe1", "#58a878", "#58a878"];
      keys.forEach((c, i) => { button(g, x0 + 1 + i * 5.6, y0 + 17, 4.4, 4, c); button(g, x0 + 1 + i * 5.6, y0 + 23, 4.4, 4, i % 3 ? "#8b979b" : "#e9eef0"); });
      g.fillStyle = "#7b1a10"; g.beginPath(); g.arc(W - 13, y0 + 23.6, 4.4, 0, TAU); g.fill(); g.fillStyle = rad(g, W - 14.4, y0 + 21.8, 5, [0, "#ff9a80"], [0.5, "#e2402a"], [1, "#8c1c10"]); g.beginPath(); g.arc(W - 13, y0 + 23, 3.7, 0, TAU); g.fill();
      g.fillStyle = "#20292d"; rr(g, W - 25, y0 + 1, 17, 14, 1.5); g.fill(); g.fillStyle = "#f7f4e6"; g.fillRect(W - 23, y0 - 0.5, 13, 10.5);
      a.paper = { x: W - 23, y: y0 - 0.5, w: 13, h: 10.5 };
    },
    "core-memory": ({ g, x0, y0, w, h, a }) => {
      h -= 3; recess(g, x0, y0, w, h - 6, 2, "#0b0d18");
      // three planes of ferrite rings, threaded on copper
      for (let p = 0; p < 3; p++) {
        const x = x0 + 2.5 + p * 23.4, y = y0 + 2, pw = 20.4, ph = h - 10; g.fillStyle = "#c9a86a"; g.fillRect(x - 0.8, y - 0.8, pw + 1.6, ph + 1.6); g.fillStyle = "#15142a"; g.fillRect(x, y, pw, ph);
        g.strokeStyle = "rgba(240,150,90,0.55)"; g.lineWidth = 0.35; for (let i = 0; i < 9; i++) { const q = x + 1.4 + i * 2.2; g.beginPath(); g.moveTo(q, y); g.lineTo(q, y + ph); g.stroke(); } for (let j = 0; j < 8; j++) { const q = y + 1.3 + j * 2.25; g.beginPath(); g.moveTo(x, q); g.lineTo(x + pw, q); g.stroke(); }
        g.strokeStyle = "#5a5470"; g.lineWidth = 0.55; for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.ellipse(x + 1.4 + i * 2.2, y + 1.3 + j * 2.25, 0.85, 0.5, (i + j) % 2 ? 0.8 : -0.8, 0, TAU); g.stroke(); }
        a.cores.push({ x: x + 1.4, y: y + 1.3, dx: 2.2, dy: 2.25, cols: 9, rows: 8 });
      }
      pane(g, x0, y0, w, h - 6);
    },
    "magnetic-drum": ({ g, x0, y0, w, h, a }) => {
      h -= 3; recess(g, x0, y0, w, h - 6, 2, "#0a0d10");
      const y = y0 + 3, dh = h - 12; g.fillStyle = lin(g, 0, y, 0, y + dh, [0, "#1c100a"], [0.25, "#8a5230"], [0.4, "#c98a5c"], [0.7, "#5e341c"], [1, "#160c07"]); g.fillRect(x0 + 7, y, w - 14, dh);
      for (const x of [x0 + 2.5, x0 + w - 7.5]) { g.fillStyle = lin(g, 0, y - 1, 0, y + dh + 1, [0, "#5a676c"], [0.35, "#eaf1f3"], [1, "#4a565b"]); rr(g, x, y - 1, 5, dh + 2, 1.4); g.fill(); }
      a.drums.push({ x: x0 + 8, y, w: w - 16, h: dh });
      // the heads sit on a bar over the surface
      g.fillStyle = alu(g, x0 + 6, y0, w - 12, 4); g.fillRect(x0 + 6, y0 + 0.6, w - 12, 2.2); for (let k = 0; k < 12; k++) { g.fillStyle = "#e9eef0"; g.fillRect(x0 + 10 + k * 4.6, y0 + 2.4, 1.7, 3); }
      a.lamps.push({ x: x0 + w - 5, y: y0 + h - 2.8 });
    },
    "io-channel": ({ g, W, x0, y0, w, h, a }) => {
      // sockets at both ends and a bright window in between where the characters stream past
      recess(g, x0, y0, w, 13, 1.5, "#12191c"); recess(g, x0, y0 + h - 23, w, 13, 1.5, "#12191c");
      for (const y of [y0 + 3, y0 + h - 20]) for (let k = 0; k < 4; k++) { g.fillStyle = "#e4c06a"; g.beginPath(); g.arc(x0 + 5 + k * 6, y + 1.6, 1.7, 0, TAU); g.fill(); g.fillStyle = "#120d06"; g.beginPath(); g.arc(x0 + 5 + k * 6, y + 1.6, 0.8, 0, TAU); g.fill(); g.strokeStyle = ["#d8554a", "#e0b64a", "#58b0d8", "#58b078"][k]; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x0 + 5 + k * 6, y + 2); g.quadraticCurveTo(x0 + 4 + k * 6, y + 6, x0 + 6 + k * 5.4, y + 9); g.stroke(); }
      const fy = y0 + 16, fh = h - 42; recess(g, x0 + 3, fy, w - 6, fh, 1.5, "#06120f");
      a.flow = { x: x0 + 5, y: fy + 2, w: w - 10, h: fh - 4 };
      pane(g, x0 + 3, fy, w - 6, fh);
      a.lamps.push({ x: W / 2 - 6, y: y0 + h - 4.6 - 21.8 + 0 }, { x: W / 2 + 6, y: y0 + h - 4.6 - 21.8 });
    },
    "tape-drive": ({ g, W, x0, y0, w, h, a }) => {
      recess(g, x0, y0, w, h - 10, 2, "#1a2226");
      g.fillStyle = lin(g, 0, y0, 0, y0 + h, [0, "#3a464b"], [1, "#1d262a"]); rr(g, x0 + 1, y0 + 1, w - 2, h - 12, 1.5); g.fill();
      const r = 12.6, cy1 = y0 + 14.6, cy2 = y0 + 44; reel(g, W / 2, cy1, r); reel(g, W / 2, cy2, r);
      a.reels = [{ x: W / 2, y: cy1, r }, { x: W / 2, y: cy2, r }];
      // the head block between the reels
      g.fillStyle = alu(g, x0 + 9, y0 + 27, 10, 5); rr(g, W / 2 - 6, y0 + 27, 12, 4.6, 1); g.fill(); g.fillStyle = "#12191c"; g.fillRect(W / 2 - 1.4, y0 + 27.4, 2.8, 3.8);
      pane(g, x0, y0, w, h - 10);
      a.lamps.push({ x: x0 + 4, y: y0 + h - 13 }, { x: x0 + 9, y: y0 + h - 13 });
    },
    "disk-file": ({ g, W, H, x0, y0, w, h, a }) => {
      recess(g, x0, y0, w, h - 9, 3, "#0c1215");
      const cx = W / 2 - 4, cy = y0 + 31, r = 28;
      for (let k = 3; k >= 0; k--) { g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.arc(cx + k * 0.9, cy + k * 1.1 + 0.8, r, 0, TAU); g.fill(); g.fillStyle = rad(g, cx + k * 0.9, cy + k * 1.1, r, [0, "#6a4a34"], [0.4, "#7d5539"], [0.96, "#5a3a26"], [1, "#d6b48a"]); g.beginPath(); g.arc(cx + k * 0.9, cy + k * 1.1, r, 0, TAU); g.fill(); }
      g.strokeStyle = "rgba(30,14,6,0.35)"; g.lineWidth = 0.4; for (let k = 11; k < 27; k += 1.6) { g.beginPath(); g.arc(cx, cy, k, 0, TAU); g.stroke(); }
      g.fillStyle = rad(g, cx - 2, cy - 2, 9, [0, "#ffffff"], [0.4, "#b8c4c8"], [1, "#56646a"]); g.beginPath(); g.arc(cx, cy, 7.4, 0, TAU); g.fill();
      a.platter = { x: cx, y: cy, r };
      g.fillStyle = alu(g, W - 17, y0 + 45, 9, 14); rr(g, W - 17, y0 + 44, 8.5, 16, 1.6); g.fill(); g.fillStyle = "#20292d"; g.beginPath(); g.arc(W - 12.8, y0 + 52, 2.6, 0, TAU); g.fill();
      a.lamps.push({ x: 13, y: H - 11.5 }, { x: 18, y: H - 11.5 });
    },
    "terminal": ({ g, W, x0, y0, w, h, a }) => {
      // a teletype seen from the operator's chair
      g.fillStyle = lin(g, 0, y0, 0, y0 + 14, [0, "#c9d2cf"], [1, "#7e8a88"]); rr(g, x0 - 1, y0 + 4, w + 2, 11, 2); g.fill();
      g.fillStyle = "#f7f4e6"; g.fillRect(x0 + 4, y0 - 3, w - 8, 12); g.fillStyle = "#151c1f"; rr(g, x0 + 2, y0 + 8, w - 4, 3.4, 1.4); g.fill();
      a.paper = { x: x0 + 4, y: y0 - 3, w: w - 8, h: 11 };
      g.fillStyle = "#2a3438"; rr(g, x0 - 0.5, y0 + 17, w + 1, 12.5, 1.6); g.fill();
      for (let r = 0; r < 3; r++) for (let c = 0; c < 8 - (r === 2 ? 2 : 0); c++) { g.fillStyle = r === 0 && c === 7 ? "#d8554a" : "#dfe6e2"; g.beginPath(); g.arc(x0 + 3 + c * 3.2 + r * 0.9 + (r === 2 ? 2 : 0), y0 + 20 + r * 3.3, 1.15, 0, TAU); g.fill(); }
      a.lamps.push({ x: W - 9.5, y: y0 + 13 }); void h;
    },
    "chilled-air": ({ g, W, H, x0, y0, w, a }) => {
      const r = 23, cx = W / 2 + 7, cy = H / 2 - 5;
      recess(g, x0, y0, 13, 60, 1.5, "#0f1619"); for (let k = 0; k < 10; k++) { g.fillStyle = lin(g, 0, y0 + 2 + k * 5.8, 0, y0 + 6 + k * 5.8, [0, "#eaf4f7"], [1, "#4a5b62"]); rr(g, x0 + 1.4, y0 + 2 + k * 5.8, 10.2, 3.4, 0.8); g.fill(); }
      g.fillStyle = alu(g, cx - r, cy - r, r * 2, r * 2); g.beginPath(); g.arc(cx, cy, r + 2.6, 0, TAU); g.fill(); g.fillStyle = rad(g, cx, cy, r, [0, "#10222b"], [1, "#04090c"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      a.fans.push({ x: cx, y: cy, r }); a.guard = { x: cx, y: cy, r };
      // frost on the lower lip
      g.fillStyle = lin(g, 0, y0 + 56, 0, y0 + 63, [0, "rgba(235,250,255,0)"], [1, "rgba(235,250,255,0.55)"]); g.fillRect(x0 + 14, y0 + 56, w - 14, 7);
      a.lamps.push({ x: 13, y: H - 11.5 });
    },
  },
};
