import type { Look } from "../look";
import { BAKE, lin, noise, rad, recess, rr, TAU, type G } from "../paint";

// 1975 to 1990: bare circuit boards on a mat. Solder mask, gold, black plastic, and white print that says what is what.

const MASK: Record<string, [string, string, string]> = {
  green: ["#1f7a4c", "#0e4a2c", "#2fa066"], blue: ["#1c4f8a", "#0c2c54", "#3a7cc0"], red: ["#8a2f2c", "#521614", "#bf5a50"], black: ["#2a3034", "#12161a", "#4a555c"],
};
const GOLD: [number, string][] = [[0, "#fff0b8"], [0.45, "#d9ac4a"], [1, "#8a6420"]];

/** A board with rounded corners, plated holes and copper running under the mask. */
function board(g: G, W: number, H: number, mask: keyof typeof MASK, seed: number) {
  const [hi, lo, trace] = MASK[mask], p = 2.5, n = noise(seed);
  g.save();
  g.shadowColor = "rgba(0,0,0,0.75)"; g.shadowBlur = 7 * BAKE; g.shadowOffsetY = 4 * BAKE;
  g.fillStyle = lin(g, 0, p, W, H - p, [0, hi], [1, lo]); rr(g, p, p, W - p * 2, H - p * 2, 3.5); g.fill();
  g.restore();
  g.save(); rr(g, p, p, W - p * 2, H - p * 2, 3.5); g.clip();
  g.strokeStyle = trace; g.lineCap = "round"; g.lineJoin = "round";
  for (let i = 0; i < (W * H) / 210; i++) {
    let x = Math.round((n() * W) / 3) * 3, y = Math.round((n() * H) / 3) * 3; g.globalAlpha = 0.28 + n() * 0.3; g.lineWidth = 0.5 + (n() > 0.8 ? 0.5 : 0);
    g.beginPath(); g.moveTo(x, y); const l = 8 + n() * 26, d = n() > 0.5 ? 1 : -1; if (n() > 0.5) { g.lineTo(x + l, y); g.lineTo(x + l + 5, y + 5 * d); g.lineTo(x + l + 5 + n() * 14, y + 5 * d); x += l; } else { g.lineTo(x, y + l); g.lineTo(x + 5 * d, y + l + 5); y += l; } g.stroke();
    g.globalAlpha = 0.9; g.fillStyle = "#c9b27a"; g.beginPath(); g.arc(x, y, 0.7, 0, TAU); g.fill(); g.fillStyle = "#0b1410"; g.beginPath(); g.arc(x, y, 0.28, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = lin(g, 0, 0, W, H * 0.8, [0, "rgba(255,255,255,0.18)"], [0.3, "rgba(255,255,255,0.02)"], [0.62, "rgba(255,255,255,0.08)"], [1, "rgba(0,0,0,0.2)"]); g.fillRect(0, 0, W, H);
  g.restore();
  g.strokeStyle = "rgba(230,240,215,0.35)"; g.lineWidth = 0.7; rr(g, p + 0.5, p + 0.5, W - p * 2 - 1, H - p * 2 - 1, 3); g.stroke();
  for (const [x, y] of [[7, 7], [W - 7, 7], [7, H - 7], [W - 7, H - 7]]) { g.fillStyle = lin(g, x - 2, y - 2, x + 2, y + 2, ...GOLD); g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill(); g.fillStyle = "#0a0f0c"; g.beginPath(); g.arc(x, y, 1.3, 0, TAU); g.fill(); }
}

/** White print on the board. */
const print = (g: G, s: string, x: number, y: number, size = 4.6, align: CanvasTextAlign = "center") => { g.fillStyle = "rgba(240,246,232,0.92)"; g.font = `700 ${size}px 'Chakra Petch', sans-serif`; g.textAlign = align; g.textBaseline = "middle"; g.fillText(s, x, y); };

/** A black package with legs along its long sides. */
function dip(g: G, x: number, y: number, w: number, h: number, label = "", tall = h > w) {
  g.fillStyle = "#dfe5e6"; const n = Math.max(3, Math.floor((tall ? h : w) / 2.5));
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; if (tall) { g.fillRect(x - 1.4, y + k * h - 0.45, 1.6, 0.9); g.fillRect(x + w - 0.2, y + k * h - 0.45, 1.6, 0.9); } else { g.fillRect(x + k * w - 0.45, y - 1.4, 0.9, 1.6); g.fillRect(x + k * w - 0.45, y + h - 0.2, 0.9, 1.6); } }
  g.fillStyle = "rgba(0,0,0,0.4)"; rr(g, x + 0.5, y + 1.1, w, h, 0.8); g.fill();
  g.fillStyle = lin(g, x, y, x, y + h, [0, "#3b4146"], [0.25, "#1b1f22"], [1, "#0a0c0d"]); rr(g, x, y, w, h, 0.8); g.fill();
  g.fillStyle = "#050607"; g.beginPath(); if (tall) g.arc(x + w / 2, y, 1.2, 0, Math.PI); else g.arc(x, y + h / 2, 1.2, -Math.PI / 2, Math.PI / 2); g.fill();
  if (label) { g.save(); g.translate(x + w / 2, y + h / 2); if (tall) g.rotate(-Math.PI / 2); g.fillStyle = "rgba(214,222,222,0.85)"; g.font = `600 ${Math.min(4.4, (tall ? w : h) * 0.46)}px 'Chakra Petch', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, 0, 0.3); g.restore(); }
}
/** Ceramic with a gold lid: the chip the board is built around. */
function ceramic(g: G, x: number, y: number, w: number, h: number, label: string, base = "#d9d3c6") {
  g.fillStyle = "rgba(0,0,0,0.45)"; rr(g, x + 0.8, y + 1.6, w, h, 1.5); g.fill();
  g.fillStyle = lin(g, x, y, x + w, y + h, [0, base], [1, "#8f897d"]); rr(g, x, y, w, h, 1.5); g.fill();
  const m = Math.min(w, h) * 0.2; g.fillStyle = lin(g, x + m, y + m, x + w - m, y + h - m, [0, "#fff6cf"], [0.35, "#dcb052"], [0.6, "#a97c2c"], [1, "#f0d48a"]); rr(g, x + m, y + m, w - m * 2, h - m * 2, 1); g.fill();
  g.strokeStyle = "rgba(70,45,10,0.5)"; g.lineWidth = 0.5; g.stroke();
  g.fillStyle = "#4a3410"; g.font = `700 ${Math.min(6.5, h * 0.2)}px 'Chakra Petch', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, x + w / 2, y + h / 2 + 0.4);
}
const can = (g: G, x: number, y: number, r: number) => { g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.arc(x + 0.6, y + 1, r, 0, TAU); g.fill(); g.fillStyle = rad(g, x - r * 0.3, y - r * 0.4, r * 1.6, [0, "#eef3f6"], [0.5, "#9aa6ac"], [1, "#4a555a"]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = "rgba(20,26,28,0.6)"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x - r * 0.5, y); g.lineTo(x + r * 0.5, y); g.moveTo(x, y - r * 0.5); g.lineTo(x, y + r * 0.5); g.stroke(); };
const crystal = (g: G, x: number, y: number) => { g.fillStyle = lin(g, x, y, x, y + 5, [0, "#f5f8f9"], [0.5, "#a7b2b7"], [1, "#5d686d"]); rr(g, x, y, 11, 5, 2.5); g.fill(); g.fillStyle = "#30393d"; g.font = "600 2.9px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("4.77", x + 5.5, y + 2.8); };
const resistors = (g: G, x: number, y: number, n: number, gap = 3.4) => { const c = ["#c23a2a", "#e0a030", "#4a8a3a", "#3a5fc0", "#6a3a8a"]; for (let i = 0; i < n; i++) { g.fillStyle = "#c8ced0"; g.fillRect(x + i * gap + 0.7, y - 1.4, 0.5, 9); g.fillStyle = "#d8bd8a"; rr(g, x + i * gap, y, 1.9, 6.2, 0.9); g.fill(); for (let k = 0; k < 3; k++) { g.fillStyle = c[(i * 2 + k) % 5]; g.fillRect(x + i * gap, y + 1.1 + k * 1.6, 1.9, 0.7); } } };

/** The fast socket: a white slot along the whole right side, with a double row of gold springs. */
function socket(g: G, W: number, H: number) {
  const x = W - 10.5, y = 13, h = H - 26;
  g.fillStyle = "rgba(0,0,0,0.45)"; rr(g, x + 0.6, y + 1.2, 6.6, h, 1.2); g.fill();
  g.fillStyle = lin(g, x, 0, x + 6.6, 0, [0, "#ffffff"], [0.5, "#e4e6de"], [1, "#a9aca2"]); rr(g, x, y, 6.6, h, 1.2); g.fill();
  g.fillStyle = "#22282a"; g.fillRect(x + 2.4, y + 2, 1.8, h - 4);
  g.fillStyle = "#e8bd58"; for (let k = 0; k < Math.floor((h - 5) / 2.2); k++) { g.fillRect(x + 1.3, y + 2.6 + k * 2.2, 1.2, 1.1); g.fillRect(x + 4.1, y + 2.6 + k * 2.2, 1.2, 1.1); }
  g.save(); g.translate(x - 3.4, H / 2); g.rotate(-Math.PI / 2); print(g, "FAST ▸", 0, 0, 3.8); g.restore();
}
/** Gold fingers on the left side of a part that plugs in. */
const fingers = (g: G, H: number) => { for (let k = 0; k < Math.floor((H - 26) / 2.2); k++) { g.fillStyle = lin(g, 2, 0, 9, 0, ...GOLD); g.fillRect(2.6, 14.6 + k * 2.2, 6, 1.3); } };
const leds = (g: G, a: { lamps: { x: number; y: number }[] }, x: number, y: number, n: number, gap = 4) => { for (let i = 0; i < n; i++) { g.fillStyle = "#3d1410"; g.beginPath(); g.arc(x + i * gap, y, 1.35, 0, TAU); g.fill(); g.strokeStyle = "rgba(255,255,255,0.25)"; g.lineWidth = 0.35; g.stroke(); a.lamps.push({ x: x + i * gap, y }); } };

const BOARD: Record<string, [keyof typeof MASK, number]> = { "cisc-board": ["green", 8080], "risc-board": ["blue", 1986], "sram-cache": ["blue", 64], "math-coprocessor": ["green", 87], "bus-controller": ["green", 33], "dram-board": ["green", 4164], "ethernet-card": ["red", 10] };

export const PERSONAL_LOOK: Look = {
  cabinet: (g, W, H, def) => { const b = BOARD[def.id]; if (b) board(g, W, H, b[0], b[1]); },
  bulb: [() => {}, () => {}],
  glow: 0x9dffb0,
  lamp: { power: 0xff6a4a, compute: 0xff5a44, control: 0x7dff9a, memory: 0xffd060, io: 0x7dff9a, cooling: 0xa8e4ff },
  parts: {
    "switching-supply": ({ g, W, H, a }) => {
      // a cage of bent aluminium, with the heat escaping through the holes
      g.save(); g.shadowColor = "rgba(0,0,0,0.75)"; g.shadowBlur = 7 * BAKE; g.shadowOffsetY = 4 * BAKE;
      g.fillStyle = lin(g, 3, 0, W - 3, H, [0, "#e8edef"], [0.4, "#a4b0b5"], [0.7, "#7c898f"], [1, "#c2ccd0"]); rr(g, 3, 3, W - 6, H - 6, 2); g.fill(); g.restore();
      for (let y = 0; y < 13; y++) for (let x = 0; x < 9; x++) { g.fillStyle = "#1a2124"; g.beginPath(); g.arc(8.4 + x * 3.4 + (y % 2) * 1.7, 9 + y * 3.2, 1.05, 0, TAU); g.fill(); }
      g.fillStyle = "#f0d63c"; rr(g, 8, 54, 16, 12, 1); g.fill(); g.fillStyle = "#1c1a08"; g.font = "700 5px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("260 W", 16, 58); g.font = "600 3.2px 'Chakra Petch', sans-serif"; g.fillText("+5 +12", 16, 63);
      g.fillStyle = "#151a1c"; rr(g, 27, 54, 9, 12, 1.2); g.fill(); g.fillStyle = "#c63a2a"; rr(g, 28.6, 55.6, 5.8, 8.8, 0.8); g.fill(); g.fillStyle = "rgba(255,255,255,0.5)"; g.fillRect(31.2, 57, 0.8, 2.6);
      ["#e23c2c", "#1c1f22", "#e8c22c", "#1c1f22", "#e2742c"].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(9 + i * 6, 69); g.bezierCurveTo(9 + i * 6, 76, 13 + i * 4.4, 74, 13 + i * 4.4, 82); g.stroke(); });
      a.lamps.push({ x: 31.5, y: 60 });
    },
    "power-strip": ({ g, W, H, a }) => {
      g.save(); g.shadowColor = "rgba(0,0,0,0.7)"; g.shadowBlur = 6 * BAKE; g.shadowOffsetY = 3 * BAKE; g.fillStyle = lin(g, 0, 8, 0, 36, [0, "#fbfaf4"], [1, "#c9c6b8"]); rr(g, 3, 9, W - 6, 26, 4); g.fill(); g.restore();
      for (let i = 0; i < 2; i++) { const x = 13 + i * 12.5; g.fillStyle = "#dedbcd"; g.beginPath(); g.arc(x, H / 2, 5.4, 0, TAU); g.fill(); g.strokeStyle = "#a8a596"; g.lineWidth = 0.6; g.stroke(); g.fillStyle = "#23282a"; g.beginPath(); g.arc(x - 2.1, H / 2, 1, 0, TAU); g.arc(x + 2.1, H / 2, 1, 0, TAU); g.fill(); }
      g.fillStyle = "#7a1c12"; rr(g, W - 11, H / 2 - 4.5, 5, 9, 1); g.fill(); a.lamps.push({ x: W - 8.5, y: H / 2 });
    },
    "cisc-board": ({ g, W, H, a }) => {
      ceramic(g, 14, 30, 46, 17, "CPU", "#c9c2b4"); g.fillStyle = lin(g, 0, 28, 0, 30, ...GOLD); for (let i = 0; i < 18; i++) { g.fillRect(15 + i * 2.5, 28, 1, 2.2); g.fillRect(15 + i * 2.5, 46.8, 1, 2.2); }
      dip(g, 14, 12, 20, 6.5, "74LS245"); dip(g, 39, 12, 20, 6.5, "ROM"); dip(g, 14, 55, 24, 7, "8259"); crystal(g, 43, 55.5); resistors(g, 57, 54, 3); can(g, 66, 17, 3.6); can(g, 66, 26, 3);
      print(g, "8/16 BIT", 25, 23.6, 4.4); leds(g, a, 16, 72, 12, 4.2); socket(g, W, H);
    },
    "risc-board": ({ g, W, H, a }) => {
      // a pin grid under a finned heat sink, and memory chips so small they no longer have legs
      g.fillStyle = "rgba(0,0,0,0.5)"; rr(g, 17, 18.6, 42, 40, 2); g.fill(); g.fillStyle = "#d9d3c6"; rr(g, 16, 16.5, 42, 40, 2); g.fill();
      g.fillStyle = lin(g, ...[16, 16, 58, 56] as const, ...GOLD); for (let i = 0; i < 13; i++) for (const y of [18.4, 54.4]) { g.beginPath(); g.arc(18.4 + i * 3.1, y, 0.75, 0, TAU); g.fill(); } for (let i = 0; i < 12; i++) for (const x of [18.4, 55.6]) { g.beginPath(); g.arc(x, 18.4 + i * 3.1, 0.75, 0, TAU); g.fill(); }
      for (let i = 0; i < 9; i++) { g.fillStyle = lin(g, 22 + i * 3.5, 0, 25 + i * 3.5, 0, [0, "#2a3134"], [0.35, "#9fb0b8"], [1, "#1a2022"]); g.fillRect(21.4 + i * 3.5, 21.5, 2.9, 30); }
      g.fillStyle = "#e9eef0"; rr(g, 26, 32, 22, 9, 1); g.fill(); g.fillStyle = "#16324e"; g.font = "700 6.4px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("RISC", 37, 37);
      for (let i = 0; i < 6; i++) { g.fillStyle = "#14181a"; rr(g, 61.5, 14 + i * 7.4, 8, 5.4, 0.6); g.fill(); g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(62.4, 15 + i * 7.4, 1, 0.6); }
      dip(g, 14, 62, 15, 5.6); dip(g, 33, 62, 15, 5.6); crystal(g, 52, 62); leds(g, a, 16, 73.5, 14, 3.7); socket(g, W, H);
    },
    "sram-cache": ({ g, W, H, a }) => {
      fingers(g, H);
      for (let i = 0; i < 4; i++) dip(g, 13, 13.5 + i * 14.6, 21, 8, "64K×1", false);
      print(g, "CACHE", W / 2 + 2, 73, 5.4); leds(g, a, 15, 79.5, 5, 3.8);
    },
    "math-coprocessor": ({ g, W, H, a }) => {
      fingers(g, H); ceramic(g, 14, 13, 19, 50, "", "#cfc8ba"); g.save(); g.translate(23.5, 38); g.rotate(-Math.PI / 2); g.fillStyle = "#4a3410"; g.font = "700 8px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("× ÷ √ sin", 0, 0.5); g.restore();
      g.fillStyle = lin(g, 0, 0, 40, 0, ...GOLD); for (let i = 0; i < 19; i++) { g.fillRect(11.8, 14.5 + i * 2.5, 2.4, 1); g.fillRect(32.8, 14.5 + i * 2.5, 2.4, 1); }
      print(g, "MATH", W / 2 + 2, 71, 5.4); leds(g, a, 17, 78.5, 4, 4);
    },
    "bus-controller": ({ g, W, H, a }) => {
      ceramic(g, 9, 14, 26, 24, "BUS", "#3a4146"); dip(g, 9, 43, 26, 6, "BIOS"); recess(g, 9.5, 55, 25, 15, 1.6, "#160806"); a.hex = { x: 11.5, y: 57, w: 21, h: 11 }; leds(g, a, 14, 78, 5, 4); void W; void H;
    },
    "dram-board": ({ g, W, H, a }) => {
      for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) dip(g, 11 + i * 13.4, 8 + r * 12.4, 11, 7.6, r ? "" : "4164", false);
      print(g, "512K", 18, 35.6, 5.2); g.fillStyle = lin(g, 0, H - 9, 0, H - 4, ...GOLD); for (let i = 0; i < 17; i++) g.fillRect(29 + i * 2.6, H - 9, 1.5, 5); leds(g, a, W - 9, 36, 1); void W;
    },
    "floppy-drive": ({ g, W, H, a }) => {
      g.save(); g.shadowColor = "rgba(0,0,0,0.7)"; g.shadowBlur = 6 * BAKE; g.shadowOffsetY = 3 * BAKE; g.fillStyle = lin(g, 0, 4, 0, H - 4, [0, "#ece3cc"], [1, "#b5a98c"]); rr(g, 3, 4, W - 6, H - 8, 2.4); g.fill(); g.restore();
      g.strokeStyle = "rgba(90,78,50,0.5)"; g.lineWidth = 0.7; rr(g, 5, 6, W - 10, H - 12, 1.6); g.stroke();
      g.fillStyle = "#17181a"; rr(g, 7, 15, W - 14, 5, 1); g.fill(); g.fillStyle = "#2b2d30"; g.fillRect(8, 18.6, W - 16, 1); g.fillStyle = "#3a5a8a"; g.fillRect(10, 16.4, W - 20, 1.7);
      g.fillStyle = "rgba(0,0,0,0.35)"; rr(g, W / 2 - 6, 21.6, 12, 7, 1.2); g.fill(); g.fillStyle = lin(g, 0, 21, 0, 27, [0, "#4a4d50"], [1, "#1d1f21"]); rr(g, W / 2 - 6, 21, 12, 6.4, 1.2); g.fill();
      g.fillStyle = "#4a120c"; g.fillRect(9, 31, 5, 2.4); a.lamps.push({ x: 11.5, y: 32.2 }); g.fillStyle = "#6a5f44"; g.font = "600 3.8px 'Chakra Petch', sans-serif"; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText("360K", W - 8, 32.4);
    },
    "hard-disk": ({ g, W, H, a }) => {
      g.save(); g.shadowColor = "rgba(0,0,0,0.75)"; g.shadowBlur = 7 * BAKE; g.shadowOffsetY = 4 * BAKE; g.fillStyle = lin(g, 0, 3, W, H, [0, "#c4cccf"], [0.5, "#8a959a"], [1, "#5a656a"]); rr(g, 3, 3, W - 6, H - 6, 3); g.fill(); g.restore();
      recess(g, 6, 6, 45, H - 12, 5, "#0c1012"); const cx = 24, cy = H / 2, r = 14.6; for (let k = 2; k >= 0; k--) { g.fillStyle = rad(g, cx + k * 0.6, cy + k * 0.8, r, [0, "#6a7378"], [0.3, "#cfd8dc"], [0.55, "#8f9a9f"], [0.8, "#dfe7ea"], [1, "#6f7a7f"]); g.beginPath(); g.arc(cx + k * 0.6, cy + k * 0.8, r, 0, TAU); g.fill(); }
      a.platter = { x: cx, y: cy, r, bright: true };
      g.fillStyle = "#1f7a4c"; rr(g, 54, 7, 27, H - 14, 1.6); g.fill(); dip(g, 58, 11, 18, 7, "WD10"); dip(g, 58, 23, 10, 6); print(g, "20 MB", 67.5, 34, 4.6); leds(g, a, 74, 26, 1);
    },
    "ethernet-card": ({ g, W, H, a }) => {
      dip(g, 10, 13, 23, 9, "LANCE", false); dip(g, 10, 27, 11, 6, "", false); crystal(g, 23, 28);
      recess(g, 10, 38, 24, 17, 1.4, "#06120f"); a.flow = { x: 11.5, y: 39.5, w: 21, h: 14 };
      g.fillStyle = lin(g, 0, 60, 0, 78, [0, "#eef2f3"], [0.5, "#9aa5aa"], [1, "#59646a"]); g.beginPath(); g.arc(W / 2 - 6, 69, 7.6, 0, TAU); g.fill(); g.fillStyle = "#1a2023"; g.beginPath(); g.arc(W / 2 - 6, 69, 4.4, 0, TAU); g.fill(); g.fillStyle = "#e8bd58"; g.beginPath(); g.arc(W / 2 - 6, 69, 1.6, 0, TAU); g.fill();
      leds(g, a, 32, 65, 1); leds(g, a, 32, 72, 1); print(g, "10 Mb/s", W / 2 + 1, H - 6.6, 3.8);
    },
    "case-fan": ({ g, W, H, a }) => {
      const r = 15.4; g.save(); g.shadowColor = "rgba(0,0,0,0.7)"; g.shadowBlur = 6 * BAKE; g.shadowOffsetY = 3 * BAKE; g.fillStyle = lin(g, 3, 3, W - 3, H - 3, [0, "#3a4145"], [1, "#14181a"]); rr(g, 3, 3, W - 6, H - 6, 4); g.fill(); g.restore();
      g.fillStyle = "#06090a"; g.beginPath(); g.arc(W / 2, H / 2, r, 0, TAU); g.fill(); for (const [x, y] of [[7.4, 7.4], [W - 7.4, 7.4], [7.4, H - 7.4], [W - 7.4, H - 7.4]]) { g.fillStyle = "#c2ccd0"; g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); }
      a.fans.push({ x: W / 2, y: H / 2, r: r - 0.6 });
      g.fillStyle = "#9ad8ff"; g.beginPath(); g.moveTo(W - 3.4, H / 2); g.lineTo(W - 7.4, H / 2 - 4); g.lineTo(W - 7.4, H / 2 + 4); g.closePath(); g.fill();
    },
  },
};
