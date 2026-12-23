import type { Look } from "../look";
import { BAKE, lin, noise, rad, recess, rr, TAU, type G } from "../paint";

// From 2018 on: graphite frames, copper cold plates, and coolant the colour of a swimming pool. The heat leaves through hoses, not fans.

const JEWEL: Record<string, string> = { power: "#ffb347", compute: "#3fe6cc", control: "#ffe07a", memory: "#b9a4ff", io: "#8effa8", cooling: "#9fe8ff" };
const CODES: Record<string, string> = { "substation": "2.4 MW", "busbar": "", "gpu-rack": "GPU", "matrix-rack": "MATRIX", "inference-node": "ANSWER", "cpu-host": "HOST", "hbm-rack": "HBM", "model-store": "MODELS", "fast-switch": "", "photonic-link": "", "liquid-distributor": "", "heat-exchanger": "HX" };
const COPPER: [number, string][] = [[0, "#ffd2a6"], [0.28, "#d98a52"], [0.6, "#9a5229"], [1, "#5c2c14"]];

function cabinet(g: G, W: number, H: number, cat: string, code: string) {
  const p = 2.2;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.7)"; g.shadowBlur = 9 * BAKE; g.shadowOffsetY = 5 * BAKE;
  g.fillStyle = lin(g, 0, p, W, H, [0, "#cfd8d8"], [0.3, "#8f9c9d"], [0.7, "#5c696b"], [1, "#39444a"]); rr(g, p, p, W - p * 2, H - p * 2, 3.4); g.fill();
  g.restore();
  g.fillStyle = lin(g, 0, p, 0, H, [0, "#343e42"], [0.5, "#1f272a"], [1, "#12171a"]); rr(g, p + 2.2, p + 2.2, W - p * 2 - 4.4, H - p * 2 - 4.4, 2); g.fill();
  g.strokeStyle = "rgba(255,255,255,0.65)"; g.lineWidth = 0.7; rr(g, p + 0.5, p + 0.5, W - p * 2 - 1, H - p * 2 - 1, 3); g.stroke();
  g.strokeStyle = "rgba(0,0,0,0.55)"; rr(g, p + 2, p + 2, W - p * 2 - 4, H - p * 2 - 4, 2); g.stroke();
  if (code) {
    g.font = "700 5px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; const tw = g.measureText(code).width;
    g.fillStyle = "#e7eeec"; rr(g, W / 2 - tw / 2 - 5, H - p - 9.8, tw + 10, 6.8, 1); g.fill(); g.fillStyle = JEWEL[cat]; g.fillRect(W / 2 - tw / 2 - 5, H - p - 9.8, 1.8, 6.8); g.fillStyle = "#12191b"; g.fillText(code, W / 2 + 0.9, H - p - 6.2);
  }
}

/** A module under its cold plate: copper, four screws, a hose in and a hose out. */
function plate(g: G, x: number, y: number, w: number, h: number) {
  g.fillStyle = "#0c2420"; rr(g, x - 0.7, y, w + 1.4, h, 0.8); g.fill();
  g.fillStyle = lin(g, x, y, x + w, y + h, ...COPPER); rr(g, x, y + h * 0.16, w, h * 0.68, 0.7); g.fill();
  g.fillStyle = "rgba(255,240,220,0.5)"; g.fillRect(x + 0.4, y + h * 0.17, w - 0.8, 0.5);
  g.fillStyle = "#3a1c0c"; for (const [a, b] of [[0.16, 0.26], [0.84, 0.26], [0.16, 0.74], [0.84, 0.74]]) { g.beginPath(); g.arc(x + w * a, y + h * b, 0.42, 0, TAU); g.fill(); }
  g.fillStyle = "#1f8f80"; g.fillRect(x + w * 0.24, y - 0.3, w * 0.16, h * 0.18); g.fillRect(x + w * 0.6, y - 0.3, w * 0.16, h * 0.18);
}
function plateLit(g: G, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + h * 0.5, r = Math.max(w, h) * 0.95;
  g.fillStyle = rad(g, cx, cy, r, [0, "rgba(60,235,205,0.10)"], [0.45, "rgba(40,220,195,0.16)"], [1, "rgba(20,180,160,0)"]); g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.fillStyle = "#c9fff4"; g.fillRect(x + w * 0.1, y + h * 0.88, w * 0.8, 0.9); g.strokeStyle = "rgba(120,255,230,0.75)"; g.lineWidth = 0.6; rr(g, x, y + h * 0.16, w, h * 0.68, 0.7); g.stroke();
}
const led = (g: G, a: { lamps: { x: number; y: number }[] }, x: number, y: number, live = true) => { g.fillStyle = "#10312b"; g.fillRect(x - 0.7, y - 0.7, 1.4, 1.4); if (live) a.lamps.push({ x, y }); };
/** A hose, with the light on its upper side. */
function hose(g: G, pts: number[], r: number, color = "#1fa694", hi = "#a6fff0") {
  const draw = (w: number, c: string, dy: number) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(pts[0], pts[1] + dy); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1] + dy); g.stroke(); };
  draw(r * 2 + 1, "rgba(0,0,0,0.5)", 0.8); draw(r * 2, color, 0); draw(r * 0.5, hi, -r * 0.45);
}
function flange(g: G, x: number, y: number, r: number) {
  g.fillStyle = lin(g, x - r, y - r, x + r, y + r, [0, "#f4f8f8"], [0.5, "#96a3a5"], [1, "#4a5558"]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = "#2a3336"; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + Math.cos((k * TAU) / 6) * r * 0.74, y + Math.sin((k * TAU) / 6) * r * 0.74, r * 0.11, 0, TAU); g.fill(); }
}
/** A wafer-sized chip: gold rim, dark face, a mesh the light runs across. */
function mesh(g: G, x: number, y: number, s: number, n: number, a: { waves: { x: number; y: number; s: number; n: number }[] }) {
  g.fillStyle = lin(g, x, y, x + s, y + s, [0, "#fff0c0"], [0.4, "#d6a84c"], [1, "#7a5418"]); rr(g, x - 1.4, y - 1.4, s + 2.8, s + 2.8, 1.4); g.fill();
  g.fillStyle = lin(g, x, y, x + s, y + s, [0, "#16343a"], [1, "#081417"]); g.fillRect(x, y, s, s);
  const c = s / n; g.fillStyle = "#1f4a4c"; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g.fillRect(x + i * c + c * 0.16, y + j * c + c * 0.16, c * 0.68, c * 0.68);
  a.waves.push({ x, y, s, n });
}

export const TRAINING_LOOK: Look = {
  cabinet: (g, W, H, def) => cabinet(g, W, H, def.category, CODES[def.id] ?? ""),
  bulb: [plate, plateLit],
  glow: 0x35e0c6,
  lamp: { power: 0xffc060, compute: 0x7dffe6, control: 0xffe07a, memory: 0xc9b6ff, io: 0x9dffb4, cooling: 0xa8f0ff },
  parts: {
    "substation": ({ g, W, H, a }) => {
      // transformer tank with its cooling fins, three bushings on top
      for (let k = 0; k < 13; k++) { const x = 9 + k * 5.5; g.fillStyle = lin(g, x, 0, x + 4.2, 0, [0, "#aab7b8"], [0.35, "#e9f0f0"], [1, "#566265"]); rr(g, x, 33, 4.2, 40, 1); g.fill(); }
      g.fillStyle = lin(g, 0, 40, 0, 62, [0, "#e4ecec"], [1, "#8b999b"]); rr(g, 17, 41, W - 34, 23, 2); g.fill(); g.strokeStyle = "#465254"; g.lineWidth = 0.7; g.stroke();
      g.fillStyle = "#f7c531"; g.beginPath(); g.moveTo(31, 44.6); g.lineTo(39.4, 59.8); g.lineTo(22.6, 59.8); g.closePath(); g.fill(); g.fillStyle = "#1a1a12"; g.beginPath(); g.moveTo(32, 48.6); g.lineTo(28.2, 54.6); g.lineTo(30.8, 54.6); g.lineTo(29.6, 58.4); g.lineTo(34, 52.6); g.lineTo(31.4, 52.6); g.closePath(); g.fill();
      g.fillStyle = lin(g, 0, 44, 0, 60, [0, "#fffbe6"], [1, "#d8d0ac"]); rr(g, 46, 44.4, 22, 15.6, 1.2); g.fill(); a.meters.push({ x: 57, y: 57.6, r: 10 }); g.strokeStyle = "#2a2f33"; g.lineWidth = 0.5; for (let i = 0; i <= 6; i++) { const an = Math.PI * (1.18 + i * 0.107); g.beginPath(); g.moveTo(57 + Math.cos(an) * 8.4, 57.6 + Math.sin(an) * 9.6); g.lineTo(57 + Math.cos(an) * 10, 57.6 + Math.sin(an) * 11.4); g.stroke(); }
      for (const x of [22, 44, 66]) {
        g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.arc(x + 0.8, 21.6, 9.4, 0, TAU); g.fill();
        for (const [r, c] of [[9, "#7a3a22"], [7.4, "#b0603c"], [5.8, "#7a3a22"], [4.4, "#c8744a"]] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, 20, r, 0, TAU); g.fill(); }
        g.fillStyle = rad(g, x - 1, 19, 4, [0, "#fff2dc"], [1, "#b98a48"]); g.beginPath(); g.arc(x, 20, 2.8, 0, TAU); g.fill();
      }
      g.fillStyle = lin(g, 0, 7, 0, 11, ...COPPER); g.fillRect(12, 7, W - 24, 3); for (const x of [22, 44, 66]) g.fillRect(x - 1, 9, 2, 9);
      a.lamps.push({ x: 13, y: H - 8.6 }, { x: W - 13, y: H - 8.6 });
    },
    "busbar": ({ g, W, H, a }) => {
      recess(g, 7, 7, W - 14, H - 14, 1.4, "#0d1214");
      for (let k = 0; k < 3; k++) { const y = 10.4 + k * 8.4; g.fillStyle = "#e8e4d4"; for (const x of [11, W - 15]) { rr(g, x, y - 1.4, 4, 8.4, 0.8); g.fill(); } g.fillStyle = lin(g, 0, y, 0, y + 5.6, ...COPPER); rr(g, 5, y, W - 10, 5.6, 0.7); g.fill(); g.fillStyle = "rgba(255,244,226,0.75)"; g.fillRect(6, y + 0.7, W - 12, 0.6); for (const x of [13, W - 13]) { g.fillStyle = "#e9eeee"; g.beginPath(); g.arc(x, y + 2.8, 1.5, 0, TAU); g.fill(); g.fillStyle = "#39444a"; g.fillRect(x - 1, y + 2.5, 2, 0.6); } }
      a.lamps.push({ x: W / 2, y: H - 5.4 });
    },
    "gpu-rack": ({ g, W, H, a, bank }) => {
      hose(g, [7.4, 8, 7.4, H - 16], 1.5); hose(g, [W - 7.4, 8, W - 7.4, H - 16], 1.5, "#c8683a", "#ffd9b8");
      for (let r = 0; r < 4; r++) { const y = 6.6 + r * 16.4; bank(11, y, W - 22, 14.2, 3, 1); g.strokeStyle = "#1fa694"; g.lineWidth = 1; g.beginPath(); g.moveTo(8, y + 3); g.lineTo(11, y + 3); g.stroke(); g.strokeStyle = "#c8683a"; g.beginPath(); g.moveTo(W - 8, y + 11); g.lineTo(W - 11, y + 11); g.stroke(); led(g, a, 13.4, y + 15.4); led(g, a, 16, y + 15.4, r % 2 === 0); led(g, a, W - 13.4, y + 15.4, r % 2 === 1); }
      void H;
    },
    "matrix-rack": ({ g, W, H, a, bank }) => {
      const s = 26; for (const y of [8, 41]) { hose(g, [W / 2 - 7, y - 3.4, W / 2 - 7, y], 1.2); hose(g, [W / 2 + 7, y + s, W / 2 + 7, y + s + 3], 1.2, "#c8683a", "#ffd9b8"); mesh(g, (W - s) / 2, y, s, 8, a); }
      bank(8, 36.6, W - 16, 2.6, 6, 1); for (let k = 0; k < 6; k++) led(g, a, 11 + k * 4.4, 72, k % 2 === 0); void H;
    },
    "inference-node": ({ g, W, H, a, bank }) => {
      // short cards, many of them, each talking to somebody
      bank(7.4, 7, W - 14.8, 17, 5, 1); bank(7.4, 53, W - 14.8, 17, 5, 1);
      for (let r = 0; r < 4; r++) { const y = 27 + r * 6.3, right = r % 2 === 1, w = 15 + ((r * 7) % 9); g.fillStyle = right ? "#2a6c62" : "#d9e5e2"; rr(g, right ? W - 8.4 - w : 8.4, y, w, 4.6, 1.8); g.fill(); g.fillStyle = right ? "#bdfff2" : "#46585a"; for (let k = 0; k < 3; k++) g.fillRect((right ? W - 6 - w : 10.8) + k * (w / 3.6), y + 1.9, w / 4.6, 0.9); led(g, a, right ? 10 : W - 10, y + 2.3); }
      void H;
    },
    "cpu-host": ({ g, W, H, a }) => {
      for (const y of [8, 41]) {
        g.fillStyle = "#1a4a3c"; rr(g, 7, y, W - 14, 30, 1); g.fill(); g.strokeStyle = "rgba(180,255,220,0.25)"; g.lineWidth = 0.4; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(8, y + 3 + k * 4.6); g.lineTo(W - 8, y + 3 + k * 4.6); g.stroke(); }
        for (const x of [8.6, 11.4, W - 13.2, W - 10.4]) { g.fillStyle = lin(g, x, 0, x + 1.9, 0, [0, "#10181a"], [0.5, "#5d7076"], [1, "#10181a"]); g.fillRect(x, y + 2, 1.9, 26); g.fillStyle = "#d8b45c"; g.fillRect(x, y + 27, 1.9, 0.8); }
        g.fillStyle = lin(g, W / 2 - 7, y + 7, W / 2 + 7, y + 22, [0, "#ffffff"], [0.45, "#b9c6c8"], [1, "#707e82"]); rr(g, W / 2 - 7, y + 7.4, 14, 15, 1.2); g.fill(); g.strokeStyle = "#5c6a6e"; g.lineWidth = 0.6; g.stroke(); g.fillStyle = "#4d5a5e"; g.font = "700 4.6px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("128", W / 2, y + 13); g.fillRect(W / 2 - 4, y + 17, 8, 0.7); led(g, a, W / 2 - 4, y + 26); led(g, a, W / 2, y + 26); led(g, a, W / 2 + 4, y + 26);
      } void H;
    },
    "hbm-rack": ({ g, W, H, a }) => {
      // memory in towers, sliced so that the layers show
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const x = 8 + c * 9.8, y = 8 + r * 16.4; g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(x + 0.8, y + 1, 8.4, 14);
        for (let k = 0; k < 8; k++) { g.fillStyle = lin(g, x, 0, x + 8, 0, [0, k % 2 ? "#6a56b8" : "#d8ccff"], [0.6, k % 2 ? "#43347e" : "#9a86e6"], [1, "#2a1f55"]); g.fillRect(x, y + 1.6 + k * 1.4, 8, 1.1); }
        g.fillStyle = lin(g, x, 0, x + 8, 0, [0, "#f1ecff"], [1, "#a596dd"]); g.fillRect(x, y, 8, 1.6); g.fillStyle = "#d8b45c"; for (let k = 0; k < 4; k++) g.fillRect(x + 0.8 + k * 1.9, y + 13, 0.9, 1.3); led(g, a, x + 4, y + 0.8, (r + c) % 2 === 0);
      } void W; void H;
    },
    "model-store": ({ g, W, H, a }) => {
      const n = noise(2018), T = ["7B", "30B", "70B", "400B", "1T"];
      for (let r = 0; r < 5; r++) { const y = 7 + r * 13.4; g.fillStyle = lin(g, 0, y, 0, y + 12, [0, "#5a686c"], [0.12, "#2e383b"], [1, "#1a2022"]); rr(g, 7, y, W - 14, 12, 1); g.fill(); g.fillStyle = "#e7eeec"; rr(g, 9, y + 2, 11, 4.4, 0.6); g.fill(); g.fillStyle = "#12191b"; g.font = "700 3.8px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(T[r], 14.5, y + 4.4); g.fillStyle = "#0a0f10"; g.fillRect(9, y + 8, W - 18, 2); g.fillStyle = "#b9a4ff"; g.fillRect(9, y + 8, (W - 18) * (0.4 + n() * 0.55), 2); for (let k = 0; k < 4; k++) led(g, a, 23.4 + k * 3.4, y + 4.4, (k + r) % 2 === 0); } void H;
    },
    "fast-switch": ({ g, W, H, a }) => {
      // four doors, one for each neighbour
      const m = W / 2; for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) for (let k = -2; k <= 2; k++) { const x = m + dx * 14.6 + (dx ? 0 : k * 4.4), y = m + dy * 14.6 + (dy ? 0 : k * 4.4); g.fillStyle = "#050a0a"; g.fillRect(x - 1.7, y - 1.7, 3.4, 3.4); g.strokeStyle = "#8ea0a2"; g.lineWidth = 0.4; g.strokeRect(x - 1.7, y - 1.7, 3.4, 3.4); g.strokeStyle = "rgba(142,255,168,0.35)"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(m + dx * 9 + (dx ? 0 : k * 1.8), m + dy * 9 + (dy ? 0 : k * 1.8)); g.lineTo(x - dx * 2, y - dy * 2); g.stroke(); led(g, a, x, y, k !== 0 || dx + dy > 0); }
      g.fillStyle = "rgba(0,0,0,0.5)"; rr(g, m - 8.6, m - 7.6, 18, 18, 1.6); g.fill(); g.fillStyle = lin(g, m - 9, m - 9, m + 9, m + 9, ...COPPER); rr(g, m - 9, m - 9, 18, 18, 1.4); g.fill(); g.strokeStyle = "rgba(70,30,10,0.65)"; g.lineWidth = 0.9; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(m + k * 2.3, m - 7.4); g.lineTo(m + k * 2.3, m + 7.4); g.stroke(); } g.fillStyle = "#12191b"; g.beginPath(); g.arc(m, m, 3.6, 0, TAU); g.fill(); g.fillStyle = "#8effa8"; g.beginPath(); g.arc(m, m, 1.7, 0, TAU); g.fill(); void H;
    },
    "photonic-link": ({ g, W, H, a }) => {
      recess(g, 7, 7, W - 14, H - 14, 1.6, "#0b0e1c"); g.fillStyle = lin(g, 7, 7, W - 7, H - 7, [0, "rgba(120,160,255,0.25)"], [0.5, "rgba(255,140,220,0.12)"], [1, "rgba(120,255,210,0.22)"]); g.fillRect(8, 8, W - 16, H - 16);
      // ring resonators beside their waveguides: each ring picks one colour out of the light
      const col = ["#ff6a5a", "#ffc24a", "#7dff9a", "#5ac8ff"];
      for (let k = 0; k < 4; k++) { const y = 12 + k * 6.6; g.strokeStyle = "rgba(200,215,255,0.5)"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(8, y); g.lineTo(W - 8, y); g.stroke(); const x = 13.6 + k * 5.6; g.strokeStyle = col[k]; g.lineWidth = 0.9; g.beginPath(); g.arc(x, y + 2.7, 2.2, 0, TAU); g.stroke(); a.pulses.push({ pts: [8.6, y, W - 8.6, y], color: parseInt(col[k].slice(1), 16) }); }
      for (const x of [4.4, W - 6.4]) for (let k = 0; k < 4; k++) { g.fillStyle = "#ffd23c"; g.fillRect(x, 10.8 + k * 6.6, 2, 2.4); } a.lamps.push({ x: W / 2, y: H - 5.2 });
    },
    "liquid-distributor": ({ g, W, H, a }) => {
      hose(g, [6.6, 11, W - 6.6, 11], 2.5); hose(g, [6.6, H - 11, W - 6.6, H - 11], 2.5, "#c8683a", "#ffd9b8");
      for (const x of [11, W - 11]) { flange(g, x, 11, 4); flange(g, x, H - 11, 4); }
      g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.arc(W / 2 + 0.6, H / 2 + 1, 10.6, 0, TAU); g.fill(); flange(g, W / 2, H / 2, 10.6); g.fillStyle = rad(g, W / 2, H / 2, 7, [0, "#0f5f56"], [1, "#04201d"]); g.beginPath(); g.arc(W / 2, H / 2, 7, 0, TAU); g.fill(); a.fans.push({ x: W / 2, y: H / 2, r: 6.6 });
      a.glass.push({ x: 15.6, y: 9.4, w: W - 31.2, h: 3.2 }); a.lamps.push({ x: W / 2, y: H - 5.2 });
    },
    "heat-exchanger": ({ g, W, H, a }) => {
      // a pack of pressed plates between two heavy ends, warm water in, warmer water out
      g.fillStyle = lin(g, 0, 10, 0, 46, [0, "#8fa0a3"], [0.2, "#f2f7f7"], [0.6, "#8a989b"], [1, "#4a5659"]); rr(g, 9, 10, 9, 36, 1.4); g.fill(); rr(g, W - 18, 10, 9, 36, 1.4); g.fill();
      for (let k = 0; k < 17; k++) { const x = 19 + k * 3; g.fillStyle = lin(g, x, 0, x + 2.6, 0, [0, "#d9e4e4"], [0.5, k % 2 ? "#3fb8a6" : "#d98a52"], [1, "#2f3b3e"]); g.fillRect(x, 12, 2.5, 32); } g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(19, 14, 51, 1);
      for (const y of [16, 40]) { g.fillStyle = "#aab7b9"; g.fillRect(7, y - 1, W - 14, 2); }
      hose(g, [13.5, 40, 13.5, 63, 30, 63], 3); hose(g, [W - 13.5, 40, W - 13.5, 63, W - 30, 63], 3, "#c8683a", "#ffd9b8"); flange(g, 13.5, 40, 5); flange(g, W - 13.5, 40, 5);
      g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.arc(W / 2 + 1, 62.6, 14, 0, TAU); g.fill(); flange(g, W / 2, 61, 13.6); g.fillStyle = rad(g, W / 2, 61, 9.6, [0, "#0f5f56"], [1, "#03201c"]); g.beginPath(); g.arc(W / 2, 61, 9.6, 0, TAU); g.fill(); a.fans.push({ x: W / 2, y: 61, r: 9.2 });
      a.glass.push({ x: 17.5, y: 61, w: 9, h: 4 }, { x: W - 26.5, y: 61, w: 9, h: 4, hot: true }); a.lamps.push({ x: 13, y: H - 8.6 }, { x: W - 13, y: H - 8.6 });
    },
  },
};
