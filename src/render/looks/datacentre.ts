import type { Look } from "../look";
import { BAKE, lin, noise, rad, recess, rr, TAU, type G } from "../paint";

// 1996 to 2017: black steel racks, all the same size, and thousands of small lights that are the only sign of life.

const JEWEL: Record<string, string> = { power: "#ffb347", compute: "#5aa8ff", control: "#ffe07a", memory: "#c0a0ff", io: "#6dffb0", cooling: "#a8e4ff" };
const CODES: Record<string, string> = { "ups": "UPS 90", "rack-pdu": "PDU", "web-rack": "WEB", "multicore-rack": "MULTI", "compute-node": "COMPUTE", "load-balancer": "LB", "storage-array": "RAID", "flash-cache": "FLASH", "core-switch": "", "gateway": "WAN", "floor-cooler": "CRAC", "containment": "" };

function cabinet(g: G, W: number, H: number, cat: string, code: string) {
  const p = 2.2, pale = cat === "power" || cat === "cooling";
  g.save();
  g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 9 * BAKE; g.shadowOffsetY = 5 * BAKE;
  g.fillStyle = pale ? lin(g, 0, p, 0, H, [0, "#dfe6ea"], [0.5, "#aab5bb"], [1, "#6c787e"]) : lin(g, 0, p, 0, H, [0, "#2b3036"], [0.5, "#15181c"], [1, "#08090b"]); rr(g, p, p, W - p * 2, H - p * 2, 2.2); g.fill();
  g.restore();
  g.strokeStyle = pale ? "#f6fafb" : "#4b545c"; g.lineWidth = 0.9; rr(g, p + 0.6, p + 0.6, W - p * 2 - 1.2, H - p * 2 - 1.2, 1.8); g.stroke();
  // rack rails with their square holes
  if (!pale) for (const x of [p + 1.6, W - p - 3.4]) { g.fillStyle = "#3a4148"; g.fillRect(x, p + 3, 1.8, H - p * 2 - 6); g.fillStyle = "#0b0d0f"; for (let y = p + 5; y < H - p - 6; y += 3.4) g.fillRect(x + 0.5, y, 0.8, 1.1); }
  if (code) {
    g.font = "700 5px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; const tw = g.measureText(code).width;
    g.fillStyle = "#0a0d10"; rr(g, W / 2 - tw / 2 - 5, H - p - 9.6, tw + 10, 6.6, 1); g.fill(); g.fillStyle = JEWEL[cat]; g.fillRect(W / 2 - tw / 2 - 3.4, H - p - 7.8, 1.6, 3); g.fillStyle = "#e4ecf0"; g.fillText(code, W / 2 + 1.4, H - p - 6);
  }
}

/** One blade: a dark slab with a grille and a status light. */
function blade(g: G, x: number, y: number, w: number, h: number) {
  g.fillStyle = lin(g, x, 0, x + w, 0, [0, "#0d1013"], [0.4, "#39424a"], [1, "#12161a"]); rr(g, x, y, w, h, 0.6); g.fill();
  g.fillStyle = "#050607"; for (let k = 0; k < Math.floor(h / 2) - 3; k++) g.fillRect(x + w * 0.24, y + 5 + k * 2, w * 0.52, 0.9);
  g.fillStyle = "#8fa0ac"; g.fillRect(x + w * 0.2, y + 0.9, w * 0.6, 0.8);
}
function bladeLit(g: G, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + 3.2;
  g.fillStyle = rad(g, cx, cy, 9, [0, "rgba(110,185,255,0.85)"], [0.25, "rgba(60,140,255,0.32)"], [1, "rgba(40,110,255,0)"]); g.fillRect(cx - 9, cy - 9, 18, 18);
  g.fillStyle = "#e2f2ff"; g.fillRect(cx - w * 0.22, cy - 0.5, w * 0.44, 1); void h;
}
const led = (g: G, a: { lamps: { x: number; y: number }[] }, x: number, y: number, live = true) => { g.fillStyle = "#123022"; g.fillRect(x - 0.7, y - 0.7, 1.4, 1.4); if (live) a.lamps.push({ x, y }); };
const screen = (g: G, x: number, y: number, w: number, h: number) => { g.fillStyle = "#04080c"; rr(g, x - 1, y - 1, w + 2, h + 2, 1.4); g.fill(); g.fillStyle = lin(g, 0, y, 0, y + h, [0, "#0d2c46"], [1, "#071826"]); g.fillRect(x, y, w, h); };

export const DATACENTRE_LOOK: Look = {
  cabinet: (g, W, H, def) => cabinet(g, W, H, def.category, CODES[def.id] ?? ""),
  bulb: [blade, bladeLit],
  glow: 0x3f8cff,
  lamp: { power: 0xffc060, compute: 0x6dff9c, control: 0xffe07a, memory: 0x6dff9c, io: 0x7fe0ff, cooling: 0xa8e4ff },
  parts: {
    "ups": ({ g, W, H, a }) => {
      screen(g, 12, 11, 30, 18); g.fillStyle = "#7fe0ff"; g.font = "700 7px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("100%", 27, 17); g.fillStyle = "#3fae6a"; for (let i = 0; i < 6; i++) g.fillRect(14.6 + i * 4.2, 22.6, 3.2, 3.6);
      for (let i = 0; i < 2; i++) { g.fillStyle = "rgba(0,0,0,0.45)"; rr(g, 49 + i * 14, 10, 11, 20, 1.4); g.fill(); g.fillStyle = "#e23c2c"; rr(g, 50.4 + i * 14, i ? 20 : 11.6, 8.2, 8, 1); g.fill(); }
      // drawers of batteries
      for (let r = 0; r < 2; r++) { recess(g, 10, 35 + r * 19, W - 20, 16, 1.4, "#14181b"); for (let k = 0; k < 7; k++) { const x = 12.4 + k * 9.3, y = 37 + r * 19; g.fillStyle = lin(g, x, 0, x + 8, 0, [0, "#2c5f3e"], [0.4, "#5aa878"], [1, "#1d4229"]); rr(g, x, y, 8, 12, 0.8); g.fill(); g.fillStyle = "#d8b45c"; g.fillRect(x + 1.2, y - 0.6, 1.8, 1.4); g.fillRect(x + 5, y - 0.6, 1.8, 1.4); } }
      a.lamps.push({ x: 13, y: H - 8.4 }, { x: W - 13, y: H - 8.4 });
    },
    "rack-pdu": ({ g, W, H, a }) => {
      recess(g, 8, 8, W - 16, H - 24, 1.6, "#1a1f23");
      for (let r = 0; r < 7; r++) for (let c = 0; c < 2; c++) { const x = 11 + c * 11.5, y = 11.4 + r * 6.4; g.fillStyle = "#0a0c0e"; rr(g, x, y, 10, 5.2, 0.7); g.fill(); g.fillStyle = (r + c) % 5 ? "#ffb347" : "#3c444a"; rr(g, x + (c ? 5 : 1), y + 0.9, 3.8, 3.4, 0.5); g.fill(); }
      g.fillStyle = lin(g, 0, 57, 0, 71, [0, "#fdf6dc"], [1, "#d4c99c"]); rr(g, 11, 57.6, W - 22, 12.6, 1); g.fill(); a.meters.push({ x: W / 2, y: 67.4, r: 8.6 }); g.strokeStyle = "#2a2f33"; g.lineWidth = 0.5; for (let i = 0; i <= 6; i++) { const an = Math.PI * (1.18 + i * 0.107); g.beginPath(); g.moveTo(W / 2 + Math.cos(an) * 7.4, 67.4 + Math.sin(an) * 8.4); g.lineTo(W / 2 + Math.cos(an) * 8.8, 67.4 + Math.sin(an) * 9.8); g.stroke(); }
      a.lamps.push({ x: 11, y: H - 8.2 }, { x: W - 11, y: H - 8.2 });
    },
    "web-rack": ({ g, W, H, a }) => {
      const n = noise(1996);
      for (let r = 0; r < 12; r++) { const y = 6 + r * 5.85; g.fillStyle = lin(g, 0, y, 0, y + 5, [0, "#56616a"], [0.2, "#2c343a"], [1, "#12161a"]); g.fillRect(6.6, y, W - 13.2, 5); g.fillStyle = "#07090a"; for (let k = 0; k < 4; k++) g.fillRect(8.4 + k * 4.6, y + 1.2, 3.8, 2.6); g.fillStyle = "#6f7d86"; g.fillRect(28, y + 1.6, 3.4, 0.7); led(g, a, 33.4, y + 1.9); led(g, a, 35.6, y + 1.9, n() > 0.35); }
      void H;
    },
    "multicore-rack": ({ g, W, H, a, bank }) => {
      bank(6.6, 6, W - 13.2, 32, 7, 1); bank(6.6, 40, W - 13.2, 32, 7, 1); for (let k = 0; k < 7; k++) { led(g, a, 9 + k * 4.4, 36.6, k % 2 === 0); led(g, a, 9 + k * 4.4, 70.6, k % 2 === 1); } void H;
    },
    "compute-node": ({ g, W, H, a, bank }) => {
      bank(8, 7, W / 2 - 11, 62, 6, 2); bank(W / 2 + 3, 7, W / 2 - 11, 62, 6, 2);
      g.fillStyle = "#0a0d10"; g.fillRect(W / 2 - 2.6, 6, 5.2, H - 20); g.fillStyle = lin(g, W / 2 - 2, 0, W / 2 + 2, 0, [0, "#1a4a8a"], [0.5, "#7fc0ff"], [1, "#1a4a8a"]); g.fillRect(W / 2 - 0.8, 8, 1.6, H - 24); for (let k = 0; k < 8; k++) led(g, a, W / 2, 11 + k * 7.4);
    },
    "load-balancer": ({ g, W, H, a }) => {
      screen(g, 9, 8, W - 18, 17); g.strokeStyle = "#ffe07a"; g.lineWidth = 1.2; g.lineCap = "round"; g.beginPath(); g.moveTo(12, 16.5); g.lineTo(18, 16.5); for (const y of [11.4, 16.5, 21.6]) { g.moveTo(18, 16.5); g.bezierCurveTo(22, 16.5, 22, y, 27, y); g.lineTo(31, y); } g.stroke();
      const c = ["#58b0ff", "#ffcf5a", "#6dffb0", "#ff7a6a"];
      for (let r = 0; r < 4; r++) { const y = 29 + r * 11; g.fillStyle = "#1c2227"; g.fillRect(6.6, y, W - 13.2, 9); for (let k = 0; k < 7; k++) { g.fillStyle = "#050607"; g.fillRect(8.6 + k * 4, y + 1.4, 3, 2.6); if ((k + r) % 3) { g.strokeStyle = c[(k * 3 + r) % 4]; g.lineWidth = 1; g.beginPath(); g.moveTo(10 + k * 4, y + 3); g.quadraticCurveTo(9 + k * 4, y + 9, 11 + k * 3.6, y + 12); g.stroke(); } led(g, a, 10 + k * 4, y + 6, (k + r) % 2 === 0); } } void H;
    },
    "storage-array": ({ g, W, H, a }) => {
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { const x = 7 + c * 7.6, y = 6.4 + r * 13.4; g.fillStyle = lin(g, x, 0, x + 7, 0, [0, "#6a5f8a"], [0.3, "#3a3450"], [1, "#1d1a29"]); rr(g, x, y, 6.8, 12.2, 0.7); g.fill(); g.fillStyle = "#0b0a10"; for (let k = 0; k < 3; k++) g.fillRect(x + 1.2, y + 4.4 + k * 2, 4.4, 1); g.fillStyle = "#c9c2dc"; g.fillRect(x + 1.2, y + 10.6, 4.4, 0.8); led(g, a, x + 3.4, y + 2.2, (r + c) % 2 === 0); } void W; void H;
    },
    "flash-cache": ({ g, W, H, a }) => {
      for (let r = 0; r < 4; r++) { const y = 7 + r * 16.6; g.fillStyle = "#1b1726"; rr(g, 7, y, W - 14, 14.6, 1); g.fill(); g.fillStyle = lin(g, 7, 0, W - 7, 0, [0, "#3a2a66"], [0.5, "#8a6adf"], [1, "#3a2a66"]); g.fillRect(8.4, y + 12.2, W - 16.8, 1); a.cores.push({ x: 10, y: y + 2.4, dx: 3, dy: 2.8, cols: 9, rows: 3 }); g.fillStyle = "#322850"; for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) g.fillRect(9.1 + i * 3, y + 1.6 + j * 2.8, 2, 1.7); } void H;
    },
    "core-switch": ({ g, W, H, a }) => {
      for (let r = 0; r < 4; r++) for (let k = 0; k < 8; k++) { const x = 7.4 + k * 3.8, y = 7.4 + r * 7.4; g.fillStyle = "#040506"; g.fillRect(x, y, 3, 3.4); led(g, a, x + 1.5, y + 5, (k * 3 + r) % 3 !== 0); } void W; void H;
    },
    "gateway": ({ g, W, H, a }) => {
      // glass fibres, each of them carrying a city
      recess(g, 7, 7, W - 14, 34, 1.6, "#0b0f12"); const n = noise(10);
      for (let i = 0; i < 15; i++) { const x = 9.5 + i * 1.8, y = 10 + n() * 6; g.strokeStyle = i % 4 ? "rgba(255,214,70,0.85)" : "rgba(90,220,255,0.9)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + n() * 8 - 4, 22, W / 2 + (i - 7) * 0.5, 26, W / 2 + (i - 7) * 0.34, 40); g.stroke(); g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x, y, 0.8, 0, TAU); g.fill(); }
      recess(g, 9, 45, W - 18, 24, 1.4, "#06120f"); a.flow = { x: 11, y: 46.6, w: W - 22, h: 20.6 }; for (let k = 0; k < 6; k++) led(g, a, 11.4 + k * 4.3, 72.6); void H;
    },
    "floor-cooler": ({ g, W, H, a }) => {
      const r = 21; for (const [cx, cy] of [[W / 2, H / 2 - 5]]) { g.fillStyle = lin(g, cx - r, cy - r, cx + r, cy + r, [0, "#ffffff"], [0.5, "#93a0a7"], [1, "#e4ebee"]); g.beginPath(); g.arc(cx, cy, r + 3, 0, TAU); g.fill(); g.fillStyle = rad(g, cx, cy, r, [0, "#0d2738"], [1, "#040a0f"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); a.fans.push({ x: cx, y: cy, r }); a.guard = { x: cx, y: cy, r }; }
      for (const x of [8, W - 15]) for (let k = 0; k < 14; k++) { g.fillStyle = lin(g, 0, 8 + k * 4.5, 0, 11 + k * 4.5, [0, "#5f6d75"], [1, "#e8eef0"]); g.fillRect(x, 8 + k * 4.5, 7, 2.8); }
      a.lamps.push({ x: 13, y: H - 8.4 }, { x: W - 13, y: H - 8.4 });
    },
    "containment": ({ g, W, H }) => {
      // a perforated floor tile that sends the cold where it points
      g.fillStyle = lin(g, 3, 3, W - 3, H - 3, [0, "#eef6fa"], [1, "#a9c0cc"]); rr(g, 4, 4, W - 8, H - 8, 1.6); g.fill(); g.fillStyle = "#16323f"; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(8.4 + x * 3.9, 8.4 + y * 3.9, 1.25, 0, TAU); g.fill(); }
      g.fillStyle = "#5fc8ff"; g.beginPath(); g.moveTo(W - 3.4, H / 2); g.lineTo(W - 8.4, H / 2 - 5); g.lineTo(W - 8.4, H / 2 + 5); g.closePath(); g.fill();
    },
  },
};
