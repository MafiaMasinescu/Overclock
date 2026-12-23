import type { Look } from "../look";
import { BAKE, lin, noise, rad, recess, rr, TAU, type G } from "../paint";

// From 2048 on: dark anodised cabinets that make no sound, gold wherever it is cold, and a violet glow for as long as a chip remembers.

const JEWEL: Record<string, string> = { power: "#ffb347", compute: "#b79bff", control: "#ffe07a", memory: "#8ad0ff", io: "#8effc8", cooling: "#dfe8ff" };
const CODES: Record<string, string> = { "filtered-supply": "240 kW", "superconducting-qpu": "", "modular-qpu": "", "cryostat": "10 mK", "compressor": "He", "magnetic-shield": "", "classical-processor": "CLASSIC", "hybrid-scheduler": "", "pulse-generator": "PULSE", "readout-amplifier": "", "syndrome-memory": "SYNDR", "error-decoder": "DECODE" };
const GOLD: [number, string][] = [[0, "#fff6d6"], [0.25, "#f0c468"], [0.55, "#b9822e"], [0.8, "#e2b050"], [1, "#6e4814"]];

function cabinet(g: G, W: number, H: number, id: string, cat: string, code: string) {
  if (id === "magnetic-shield") return;
  const p = 2.2, chip = cat === "compute", r = chip ? 3 : 5;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.85)"; g.shadowBlur = 10 * BAKE; g.shadowOffsetY = 5 * BAKE;
  g.fillStyle = chip ? lin(g, p, p, W, H, ...GOLD) : lin(g, 0, p, W, H, [0, "#5a5480"], [0.35, "#38345a"], [0.75, "#231f3c"], [1, "#15122a"]); rr(g, p, p, W - p * 2, H - p * 2, r); g.fill();
  g.restore();
  if (!chip) { g.fillStyle = lin(g, 0, p, 0, H, [0, "#2c2848"], [0.5, "#1c1932"], [1, "#100e20"]); rr(g, p + 1.8, p + 1.8, W - p * 2 - 3.6, H - p * 2 - 3.6, r - 1.4); g.fill(); }
  g.strokeStyle = chip ? "rgba(255,250,225,0.85)" : "rgba(205,192,255,0.55)"; g.lineWidth = 0.7; rr(g, p + 0.5, p + 0.5, W - p * 2 - 1, H - p * 2 - 1, r - 0.4); g.stroke();
  if (code) {
    g.font = "700 5px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; const tw = g.measureText(code).width;
    g.fillStyle = "#0d0b1a"; rr(g, W / 2 - tw / 2 - 5, H - p - 10, tw + 10, 6.8, 3); g.fill(); g.fillStyle = JEWEL[cat]; g.beginPath(); g.arc(W / 2 - tw / 2 - 1.6, H - p - 6.6, 1.1, 0, TAU); g.fill(); g.fillStyle = "#ece6ff"; g.fillText(code, W / 2 + 1.6, H - p - 6.4);
  }
}

/** A qubit: a small cross of metal with a line that winds away from it. */
function qubit(g: G, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + h / 2; g.strokeStyle = "#8c94b8"; g.lineWidth = 1; g.lineCap = "round"; g.beginPath(); g.moveTo(cx - w * 0.34, cy); g.lineTo(cx + w * 0.34, cy); g.moveTo(cx, cy - w * 0.34); g.lineTo(cx, cy + w * 0.34); g.stroke();
}
function qubitLit(g: G, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + h / 2, r = Math.max(w, h) * 1.1;
  g.fillStyle = rad(g, cx, cy, r, [0, "rgba(205,180,255,0.85)"], [0.3, "rgba(150,110,255,0.4)"], [1, "rgba(110,70,255,0)"]); g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.strokeStyle = "#f6f0ff"; g.lineWidth = 1; g.lineCap = "round"; g.beginPath(); g.moveTo(cx - w * 0.34, cy); g.lineTo(cx + w * 0.34, cy); g.moveTo(cx, cy - w * 0.34); g.lineTo(cx, cy + w * 0.34); g.stroke();
}
const led = (g: G, a: { lamps: { x: number; y: number }[] }, x: number, y: number, live = true) => { g.fillStyle = "#1d1838"; g.fillRect(x - 0.7, y - 0.7, 1.4, 1.4); if (live) a.lamps.push({ x, y }); };
function connector(g: G, x: number, y: number, r = 2) { g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.arc(x + 0.4, y + 0.7, r + 0.3, 0, TAU); g.fill(); g.fillStyle = rad(g, x - r * 0.3, y - r * 0.4, r * 1.5, [0, "#fff6d6"], [0.6, "#d6a044"], [1, "#6e4814"]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = "#1a1308"; g.beginPath(); g.arc(x, y, r * 0.36, 0, TAU); g.fill(); }
/** Coaxial line, bent by hand. */
function coax(g: G, pts: number[], w = 1.3) { const d = (lw: number, c: string, dy: number) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(pts[0], pts[1] + dy); g.bezierCurveTo(pts[2], pts[3] + dy, pts[4], pts[5] + dy, pts[6], pts[7] + dy); g.stroke(); }; d(w + 0.9, "rgba(0,0,0,0.55)", 0.5); d(w, "#c98a3c", 0); d(w * 0.35, "#ffe6b0", -w * 0.2); }
function die(g: G, x: number, y: number, s: number) {
  g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(x + 0.6, y + 0.9, s, s); g.fillStyle = lin(g, x, y, x + s, y + s, [0, "#2b3158"], [0.5, "#161a38"], [1, "#0a0c1e"]); g.fillRect(x, y, s, s); g.strokeStyle = "rgba(170,180,230,0.5)"; g.lineWidth = 0.4; g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
}
/** Resonators: lines folded until they are long enough for their note. */
function meander(g: G, x: number, y: number, w: number, n: number) { g.strokeStyle = "rgba(150,165,225,0.75)"; g.lineWidth = 0.45; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < n; i++) { const yy = y + i * 1.1; g.lineTo(i % 2 ? x : x + w, yy); g.lineTo(i % 2 ? x : x + w, yy + 1.1); } g.stroke(); }

export const QUANTUM_LOOK: Look = {
  cabinet: (g, W, H, def) => cabinet(g, W, H, def.id, def.category, CODES[def.id] ?? ""),
  bulb: [qubit, qubitLit],
  glow: 0x9a70ff,
  lamp: { power: 0xffc060, compute: 0xd0b8ff, control: 0xffe07a, memory: 0x9ad8ff, io: 0x9dffd0, cooling: 0xe8eeff },
  parts: {
    "filtered-supply": ({ g, W, H, a }) => {
      // three coils and a row of capacitors: the grid's noise ends here
      for (const [x, y] of [[23, 24], [W - 23, 24]]) { g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.arc(x + 0.8, y + 1.4, 15, 0, TAU); g.fill(); for (let k = 0; k < 30; k++) { const an = (k / 30) * TAU, c = Math.cos(an), s = Math.sin(an); g.strokeStyle = k % 2 ? "#e0925a" : "#9a5229"; g.lineWidth = 2.3; g.beginPath(); g.moveTo(x + c * 6, y + s * 6); g.lineTo(x + c * 14, y + s * 14); g.stroke(); } g.fillStyle = "#14112a"; g.beginPath(); g.arc(x, y, 5.6, 0, TAU); g.fill(); g.strokeStyle = "#ffcf9e"; g.lineWidth = 0.6; g.beginPath(); g.arc(x, y, 13.4, Math.PI * 1.05, Math.PI * 1.7); g.stroke(); }
      for (let k = 0; k < 7; k++) { const x = 13 + k * 10.4, y = 52; g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.arc(x + 0.6, y + 1, 4.6, 0, TAU); g.fill(); g.fillStyle = rad(g, x - 1.4, y - 1.6, 6.4, [0, "#e9f0ff"], [0.5, "#8ea0d0"], [1, "#33406a"]); g.beginPath(); g.arc(x, y, 4.4, 0, TAU); g.fill(); g.strokeStyle = "#1d2440"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x + 2, y); g.moveTo(x, y - 2); g.lineTo(x, y + 2); g.stroke(); }
      // the same wave before and after
      for (const [x, clean] of [[12, false], [48, true]] as const) { g.fillStyle = "#070512"; rr(g, x, 60, 28, 11, 1.2); g.fill(); g.strokeStyle = clean ? "#8effc8" : "#ffb347"; g.lineWidth = 0.9; g.beginPath(); const n = noise(48); for (let k = 0; k <= 26; k++) { const yy = 65.5 - Math.sin((k / 26) * TAU) * 3.6 + (clean ? 0 : (n() - 0.5) * 3.2); if (k) g.lineTo(x + 1 + k, yy); else g.moveTo(x + 1, yy); } g.stroke(); }
      g.fillStyle = "#cfc2ff"; g.beginPath(); g.moveTo(41.6, 63); g.lineTo(46, 65.5); g.lineTo(41.6, 68); g.closePath(); g.fill(); a.lamps.push({ x: 13, y: H - 8.8 }, { x: W - 13, y: H - 8.8 });
    },
    "superconducting-qpu": ({ g, W, H, a, bank }) => {
      const s = 22, x = (W - s) / 2; die(g, x, x, s); for (const [mx, my] of [[x + 1.4, x + 2], [x + s - 6, x + s - 8]]) meander(g, mx, my, 4.6, 6); bank(x + 5, x + 5, 12, 12, 2, 2);
      for (let k = 0; k < 4; k++) for (const [cx, cy] of [[11 + k * 7.4, 6], [11 + k * 7.4, H - 6], [6, 11 + k * 7.4], [W - 6, 11 + k * 7.4]]) connector(g, cx, cy, 1.5); g.strokeStyle = "rgba(255,236,190,0.8)"; g.lineWidth = 0.35; for (let k = 0; k < 9; k++) { const q = x + 1.5 + k * 2.4; for (const [x0, y0, x1, y1] of [[q, x, q, x - 2.6], [q, x + s, q, x + s + 2.6], [x, q, x - 2.6, q], [x + s, q, x + s + 2.6, q]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } } void a;
    },
    "modular-qpu": ({ g, W, H, a, bank }) => {
      // four chips, joined so well that they count as one
      for (const [x, y] of [[8.6, 8.6], [23.4, 8.6], [8.6, 23.4], [23.4, 23.4]]) { die(g, x, y, 12); bank(x + 1.6, y + 1.6, 8.8, 8.8, 2, 2); }
      g.fillStyle = "#e8e0ff"; for (const [x, y, w, h] of [[20.4, 11, 3.2, 1], [20.4, 16, 3.2, 1], [20.4, 26, 3.2, 1], [20.4, 31, 3.2, 1], [11, 20.4, 1, 3.2], [16, 20.4, 1, 3.2], [26, 20.4, 1, 3.2], [31, 20.4, 1, 3.2]]) g.fillRect(x, y, w, h);
      a.pulses.push({ pts: [12, 22, 32, 22], color: 0xc9b0ff }, { pts: [22, 12, 22, 32], color: 0xc9b0ff }); for (const [x, y] of [[5.6, 5.6], [W - 5.6, 5.6], [5.6, H - 5.6], [W - 5.6, H - 5.6]]) connector(g, x, y, 1.7);
    },
    "cryostat": ({ g, W, H, a }) => {
      // seen from above: plate under plate, each one colder, and the lines going down
      const c = W / 2, cy = H / 2 - 4; g.fillStyle = "rgba(0,0,0,0.55)"; g.beginPath(); g.arc(c + 1, cy + 2.4, 34, 0, TAU); g.fill();
      for (const [r, dark] of [[33.4, 0], [27.2, 1], [21, 0], [14.8, 1], [9, 0]] as const) { g.fillStyle = dark ? lin(g, c - r, cy - r, c + r, cy + r, [0, "#7a5018"], [0.5, "#c08a34"], [1, "#4a2e0c"]) : lin(g, c - r, cy - r, c + r, cy + r, ...GOLD); g.beginPath(); g.arc(c, cy, r, 0, TAU); g.fill(); g.strokeStyle = "rgba(255,248,220,0.65)"; g.lineWidth = 0.6; g.beginPath(); g.arc(c, cy, r - 0.6, Math.PI * 0.95, Math.PI * 1.75); g.stroke(); const n = Math.round(r / 2.6); for (let k = 0; k < n; k++) { const an = (k / n) * TAU + r; g.fillStyle = "#3a240a"; g.beginPath(); g.arc(c + Math.cos(an) * (r - 3), cy + Math.sin(an) * (r - 3), 0.8, 0, TAU); g.fill(); } }
      for (let k = 0; k < 8; k++) { const an = (k / 8) * TAU + 0.2, p = (r: number, o: number) => [c + Math.cos(an + o) * r, cy + Math.sin(an + o) * r]; coax(g, [...p(30, 0), ...p(23, 0.34), ...p(17.4, -0.3), ...p(11.4, 0.06)], 1.2); }
      g.fillStyle = rad(g, c, cy, 8, [0, "#e9f2ff"], [0.35, "#8f9cff"], [1, "#160f36"]); g.beginPath(); g.arc(c, cy, 6.4, 0, TAU); g.fill(); a.mist.push({ x: c, y: cy, r: 28 }); a.lamps.push({ x: 13, y: H - 8.8 }, { x: W - 13, y: H - 8.8 });
    },
    "compressor": ({ g, W, H, a }) => {
      // two pistons that never stop, on rubber feet that are not enough
      g.fillStyle = lin(g, 7, 0, W - 7, 0, [0, "#3b4260"], [0.3, "#dfe8ff"], [0.5, "#a8b4d8"], [1, "#2a3050"]); rr(g, 8, 7, W - 16, 42, 9); g.fill(); g.fillStyle = "rgba(20,24,44,0.4)"; for (let k = 0; k < 9; k++) g.fillRect(8, 12 + k * 3.6, W - 16, 1); g.fillStyle = "#1a1c30"; rr(g, 13, 14, W - 26, 27, 3); g.fill(); a.pistons.push({ x: 15, y: 16, w: 6, h: 23 }, { x: W - 21, y: 16, w: 6, h: 23 });
      for (const [x, c0, hi] of [[13, "#8a96c0", "#f2f6ff"], [W - 13, "#c98a3c", "#ffe6b0"]] as const) { g.strokeStyle = "rgba(0,0,0,0.5)"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(x, 49); g.lineTo(x, 68); g.stroke(); g.strokeStyle = c0; g.lineWidth = 4; g.stroke(); g.strokeStyle = "rgba(20,20,40,0.5)"; g.lineWidth = 0.6; for (let y = 50; y < 68; y += 2) { g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x + 2, y + 0.8); g.stroke(); } g.strokeStyle = hi; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - 0.9, 50); g.lineTo(x - 0.9, 67); g.stroke(); }
      g.fillStyle = lin(g, 0, 53, 0, 65, [0, "#fdf6dc"], [1, "#d4c99c"]); g.beginPath(); g.arc(W / 2, 59, 6, 0, TAU); g.fill(); g.strokeStyle = "#2a2f33"; g.lineWidth = 0.5; g.stroke(); a.meters.push({ x: W / 2, y: 61.6, r: 5 }); void H;
    },
    "magnetic-shield": ({ g, W, H }) => {
      // nested shells of a grey alloy that magnetic fields prefer to the inside
      g.save(); g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 8 * BAKE; g.shadowOffsetY = 4 * BAKE; g.fillStyle = "#4a4f66"; rr(g, 6, 5, W - 12, H - 10, 7); g.fill(); g.restore();
      for (let k = 0; k < 4; k++) { const o = 6 + k * 4; g.fillStyle = lin(g, o, o, W - o, H - o, [0, k % 2 ? "#6b7190" : "#e6eaf8"], [0.45, k % 2 ? "#3c4158" : "#9aa2be"], [1, k % 2 ? "#22253a" : "#565c78"]); rr(g, o, o - 1, W - o * 2, H - o * 2 + 2, Math.max(2, 7 - k)); g.fill(); }
      g.fillStyle = "#17152a"; rr(g, 18, 17, W - 36, H - 34, 2); g.fill(); g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(9, 7.4); g.lineTo(W - 9, 7.4); g.stroke();
    },
    "classical-processor": ({ g, W, H, a }) => {
      // the last of the silicon: a dark stone with one bright seam
      g.fillStyle = lin(g, 7, 7, W - 7, H - 16, [0, "#474166"], [0.4, "#24203e"], [1, "#0f0d1e"]); rr(g, 7, 7, W - 14, H - 24, 3); g.fill(); g.strokeStyle = "rgba(210,200,255,0.3)"; g.lineWidth = 0.5; g.stroke();
      const f = lin(g, 0, 9, 0, H - 19, [0, "#ffe9a8"], [0.5, "#ffc24a"], [1, "#a8701e"]); g.save(); g.shadowColor = "#ffc860"; g.shadowBlur = 6 * BAKE; g.fillStyle = f; rr(g, W / 2 - 0.9, 11, 1.8, H - 33, 0.9); g.fill(); g.restore();
      for (let r = 0; r < 8; r++) for (const s of [-1, 1]) { const y = 13 + r * 6.8; g.fillStyle = "rgba(255,214,120,0.16)"; g.fillRect(W / 2 + (s > 0 ? 3 : -13), y, 10, 0.7); led(g, a, W / 2 + s * 4.4, y + 2.6, (r + (s > 0 ? 1 : 0)) % 2 === 0); led(g, a, W / 2 + s * 8.2, y + 2.6, r % 3 === 0); } void H;
    },
    "hybrid-scheduler": ({ g, W, H, a }) => {
      // circuits in a queue, long and short
      g.fillStyle = "#070512"; rr(g, 6.6, 6.6, W - 13.2, H - 19, 2); g.fill(); const w = [18, 11, 24, 15, 21]; for (let k = 0; k < 5; k++) { g.fillStyle = k ? `rgba(138,208,255,${0.75 - k * 0.12})` : "#e2f3ff"; rr(g, 9, 9.4 + k * 3.9, w[k], 2.4, 1.2); g.fill(); }
      g.fillStyle = "#b79bff"; g.beginPath(); g.moveTo(W - 12.6, 8.8); g.lineTo(W - 9, 10.6); g.lineTo(W - 12.6, 12.4); g.closePath(); g.fill(); for (let k = 0; k < 6; k++) led(g, a, 10 + k * 4.8, H - 8, k % 2 === 0);
    },
    "pulse-generator": ({ g, W, H, a }) => {
      for (let r = 0; r < 3; r++) { const y = 7 + r * 21.6; g.fillStyle = lin(g, 0, y, 0, y + 20, [0, "#4c4674"], [0.1, "#332e54"], [1, "#1b1832"]); rr(g, 7, y, W - 14, 20, 1.4); g.fill(); g.fillStyle = "#060410"; rr(g, 9, y + 2, W - 18, 9, 1); g.fill(); a.traces.push({ x: 9.6, y: y + 2.6, w: W - 19.2, h: 7.8, kind: r }); for (let k = 0; k < 4; k++) connector(g, 12.4 + k * 6.4, y + 15.4, 1.9); led(g, a, W - 10, y + 13); } void H;
    },
    "readout-amplifier": ({ g, W, H, a }) => {
      g.fillStyle = lin(g, 9, 9, W - 9, H - 12, ...GOLD); rr(g, 10, 10, W - 20, H - 22, 2); g.fill(); g.strokeStyle = "rgba(90,56,14,0.8)"; g.lineWidth = 0.6; g.stroke(); g.fillStyle = "#110e22"; rr(g, 14.4, 14, W - 28.8, H - 31, 1); g.fill(); g.strokeStyle = "#ffd98a"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(17, H / 2 - 2); g.lineTo(20, H / 2 - 2); g.lineTo(20, H / 2 - 5); g.lineTo(26, H / 2 - 2); g.lineTo(20, H / 2 + 1); g.lineTo(20, H / 2 - 2); g.moveTo(26, H / 2 - 2); g.lineTo(28, H / 2 - 2); g.stroke();
      connector(g, 7.4, H / 2 - 2, 2.4); connector(g, W - 7.4, H / 2 - 2, 2.4); a.pulses.push({ pts: [7.4, H / 2 - 2, W - 7.4, H / 2 - 2], color: 0x8effc8 }); for (let k = 0; k < 4; k++) led(g, a, 15 + k * 4.6, H - 7.6, k % 2 === 0);
    },
    "syndrome-memory": ({ g, W, H, a }) => {
      for (const y of [8, 40]) { recess(g, 7, y, W - 14, 29, 1.6, "#0a0818"); a.lattices.push({ x: 8.6, y: y + 1.2, w: W - 17.2, h: 26.6, cols: 7, rows: 7 }); } void H;
    },
    "error-decoder": ({ g, W, H, a }) => {
      // errors come in pairs; find who belongs to whom before the next round
      recess(g, 7, 7, W - 14, H - 24, 1.8, "#0b0818"); const n = noise(77), pts: [number, number][] = []; for (let r = 0; r < 9; r++) for (let c = 0; c < 4; c++) pts.push([12 + c * 6.7 + (n() - 0.5) * 2.4, 12 + r * 6.8 + (n() - 0.5) * 2.4]);
      g.lineWidth = 0.5; pts.forEach(([x, y], i) => { for (const j of [i + 1, i + 4, i + 5]) if (pts[j] && Math.hypot(pts[j][0] - x, pts[j][1] - y) < 11) { g.strokeStyle = "rgba(255,224,122,0.26)"; g.beginPath(); g.moveTo(x, y); g.lineTo(pts[j][0], pts[j][1]); g.stroke(); } }); for (const [x, y] of pts) { g.fillStyle = "#5a4a22"; g.beginPath(); g.arc(x, y, 1.2, 0, TAU); g.fill(); } a.matches = pts; void H;
    },
  },
};
