import type { Look } from "../look";
import { BAKE, brass, canvas, categoryColor, cylinder, gaugeFace, knob, lin, noise, PAL, rad, recess, rr, screw, shroud, TAU, type G } from "../paint";

// 1946 to 1948: wrinkle-paint cabinets with brass trim, and tubes that glow.

const CODES: Record<string, string> = {
  "mains-feed": "TX-12", "distribution-panel": "BUS", "relay-calculator": "RELAY", "tube-accumulator": "ACCUM", "tube-multiplier": "MULT",
  "master-programmer": "PROG", "function-table": "F-TBL", "mercury-delay-line": "Hg LINE", "williams-tube": "CRT MEM", "card-reader": "CARDS",
  "ventilation-fan": "", "air-handler": "AIR",
};

const ENAMEL: Record<string, [string, string]> = {
  power: ["#5a3a24", "#2a1a10"], compute: ["#3d4245", "#1a1d1f"], control: ["#54402c", "#271b11"],
  memory: ["#443a50", "#1f1a27"], io: ["#36493c", "#18221c"], cooling: ["#3c4b55", "#1b2329"],
};

export function cabinet(g: G, W: number, H: number, cat: string, code: string) {
  const [hi, lo] = ENAMEL[cat];
  const p = 2.5;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.85)"; g.shadowBlur = 9 * BAKE; g.shadowOffsetY = 5 * BAKE;
  g.fillStyle = lin(g, 0, p, 0, H - p, [0, hi], [0.5, lo], [1, "#0d0c0b"]);
  rr(g, p, p, W - p * 2, H - p * 2, 5); g.fill();
  g.restore();
  // wrinkle-paint speckle
  const n = noise(W * 7 + H * 13 + code.length);
  for (let i = 0; i < W * H * 0.05; i++) { g.fillStyle = n() > 0.5 ? "rgba(255,240,210,0.05)" : "rgba(0,0,0,0.12)"; g.fillRect(p + n() * (W - p * 2), p + n() * (H - p * 2), 0.6, 0.6); }
  g.strokeStyle = brass(g, 0, 0, W, H); g.lineWidth = 2.2;
  rr(g, p + 1, p + 1, W - p * 2 - 2, H - p * 2 - 2, 4.4); g.stroke();
  g.strokeStyle = "rgba(0,0,0,0.6)"; g.lineWidth = 0.8;
  rr(g, p + 2.6, p + 2.6, W - p * 2 - 5.2, H - p * 2 - 5.2, 3); g.stroke();
  g.strokeStyle = "rgba(255,235,190,0.14)"; g.lineWidth = 0.7;
  g.beginPath(); g.moveTo(p + 5, p + 3.6); g.lineTo(W - p - 5, p + 3.6); g.stroke();
  screw(g, p + 5, p + 5, 0.6); screw(g, W - p - 5, p + 5, 2.1); screw(g, p + 5, H - p - 5, 1.2); screw(g, W - p - 5, H - p - 5, 2.8);
  if (code) {
    // engraved maker's plate with a category jewel
    g.font = "700 5.6px 'Chakra Petch', sans-serif";
    const tw = g.measureText(code).width + 7;
    const x = W / 2 - tw / 2, y = H - p - 9.4;
    g.fillStyle = lin(g, x, y, x, y + 7, [0, "#ecd09a"], [1, "#94703a"]);
    rr(g, x, y, tw, 7, 1.2); g.fill();
    g.fillStyle = "#2a1c0a"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(code, W / 2, y + 3.8);
    const col = "#" + categoryColor(cat).toString(16).padStart(6, "0");
    g.fillStyle = rad(g, x - 5, y + 3.2, 2.8, [0, "#ffffff"], [0.35, col], [1, "#000000"]);
    g.beginPath(); g.arc(x - 5, y + 3.5, 2.1, 0, TAU); g.fill();
  }
}

/** A glass triode: base, plate structure, envelope, getter flash. */
function tube(g: G, x: number, y: number, w: number, h: number) {
  const baseH = h * 0.2, gy = y, gh = h - baseH;
  g.fillStyle = lin(g, x, 0, x + w, 0, [0, "#0a0808"], [0.35, "#4a3a2c"], [1, "#0c0a08"]);
  rr(g, x + w * 0.06, y + gh - 1, w * 0.88, baseH + 1, 1); g.fill();
  g.fillStyle = "#c9a05a"; g.fillRect(x + w * 0.06, y + gh - 1, w * 0.88, 0.8);
  g.fillStyle = "rgba(120,140,150,0.10)"; rr(g, x, gy, w, gh, w * 0.48); g.fill();
  // plates
  g.fillStyle = lin(g, x + w * 0.25, 0, x + w * 0.75, 0, [0, "#1b1c1e"], [0.5, "#50555a"], [1, "#17181a"]);
  rr(g, x + w * 0.26, gy + gh * 0.34, w * 0.48, gh * 0.5, 1); g.fill();
  g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(x + w * 0.42, gy + gh * 0.38, w * 0.16, gh * 0.42);
  // getter
  g.fillStyle = rad(g, x + w / 2, gy + gh * 0.08, w * 0.62, [0, "rgba(225,235,240,0.85)"], [0.6, "rgba(120,130,140,0.35)"], [1, "rgba(90,100,110,0)"]);
  g.save(); rr(g, x, gy, w, gh, w * 0.48); g.clip(); g.fillRect(x, gy, w, gh * 0.4); g.restore();
  // envelope
  g.strokeStyle = lin(g, x, 0, x + w, 0, [0, "rgba(220,235,240,0.75)"], [0.5, "rgba(140,160,170,0.18)"], [1, "rgba(170,190,200,0.5)"]); g.lineWidth = 0.7;
  rr(g, x, gy, w, gh, w * 0.48); g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = Math.max(0.6, w * 0.08); g.lineCap = "round";
  g.beginPath(); g.moveTo(x + w * 0.2, gy + gh * 0.3); g.lineTo(x + w * 0.2, gy + gh * 0.68); g.stroke();
}
function tubeLit(g: G, x: number, y: number, w: number, h: number) {
  const cx = x + w / 2, cy = y + h * 0.47;
  g.fillStyle = rad(g, cx, cy, w * 2.1, [0, "rgba(255,140,40,0.42)"], [0.4, "rgba(255,110,20,0.13)"], [1, "rgba(255,90,10,0)"]);
  g.fillRect(cx - w * 2.2, cy - w * 2.2, w * 4.4, w * 4.4);
  g.save(); rr(g, x, y, w, h * 0.8, w * 0.48); g.clip();
  g.fillStyle = rad(g, cx, cy, h * 0.46, [0, "rgba(255,176,80,0.95)"], [0.35, "rgba(255,120,30,0.6)"], [1, "rgba(190,50,0,0.08)"]);
  g.fillRect(x, y, w, h); g.restore();
  g.strokeStyle = "rgba(255,238,190,1)"; g.lineWidth = Math.max(0.8, w * 0.13); g.lineCap = "round"; g.shadowColor = "#ffb060"; g.shadowBlur = 5 * BAKE;
  g.beginPath(); g.moveTo(cx, cy - h * 0.16); g.lineTo(cx, cy + h * 0.17); g.stroke(); g.shadowBlur = 0;
}

export const TUBE_LOOK: Look = {
  cabinet: (g, W, H, def) => cabinet(g, W, H, def.category, CODES[def.id] ?? ""),
  bulb: [tube, tubeLit],
  glow: 0xff8a30,
  lamp: { power: PAL.amber, compute: 0xff9b3d, control: 0xff9b3d, memory: 0xd0a8ff, io: PAL.green, cooling: 0xff9b3d },
  parts: {
    "mains-feed": ({ g, W, H, x0, y0, w, a }) => {
      for (let i = 0; i < 2; i++) {
        const cx = x0 + 3 + i * 36, cw = 30, cy = y0 + 6, ch = 38;
        g.fillStyle = "#120c07"; rr(g, cx - 1, cy - 2, cw + 2, ch + 4, 4); g.fill();
        for (let k = 0; k < 9; k++) { const y = cy + k * 4.3; g.fillStyle = lin(g, cx, 0, cx + cw, 0, [0, "#4a2108"], [0.3, "#e89a5a"], [0.45, "#ffd0a0"], [0.7, "#a4541f"], [1, "#38190a"]); rr(g, cx, y, cw, 3.4, 1.6); g.fill(); }
        for (const px of [cx + 8, cx + 22]) { g.fillStyle = lin(g, px - 3, 0, px + 3, 0, [0, "#b9b3a4"], [0.4, "#fffdf4"], [1, "#8b8474"]); rr(g, px - 3, cy - 6, 6, 5, 1.5); g.fill(); }
      }
      g.save(); rr(g, x0 + 2, H - 27, w - 4, 8, 1); g.clip(); g.fillStyle = "#e8a800"; g.fillRect(x0, H - 27, w, 8); g.fillStyle = "#15110a";
      for (let k = -2; k < 14; k++) { g.beginPath(); const x = x0 + k * 8; g.moveTo(x, H - 19); g.lineTo(x + 4, H - 19); g.lineTo(x + 12, H - 27); g.lineTo(x + 8, H - 27); g.fill(); } g.restore();
      g.fillStyle = "#ffc21a"; g.beginPath(); g.moveTo(W / 2, y0 + 15); g.lineTo(W / 2 + 10, y0 + 32); g.lineTo(W / 2 - 10, y0 + 32); g.closePath(); g.fill(); g.strokeStyle = "#1a1206"; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = "#1a1206"; g.beginPath(); g.moveTo(W / 2 + 1.6, y0 + 19); g.lineTo(W / 2 - 2.6, y0 + 26); g.lineTo(W / 2 - 0.2, y0 + 26); g.lineTo(W / 2 - 1.4, y0 + 31); g.lineTo(W / 2 + 3, y0 + 24.4); g.lineTo(W / 2 + 0.6, y0 + 24.4); g.closePath(); g.fill();
      a.lamps.push({ x: W - 11, y: H - 11 }, { x: 11, y: H - 11 });
    },
    "distribution-panel": ({ g, W, H, x0, y0, w, h, a }) => {
      recess(g, x0, y0, w, h - 6, 2, "#1c1f20");
      for (let k = 0; k < 3; k++) { const x = x0 + 5 + k * 9; g.fillStyle = lin(g, x - 2, 0, x + 2, 0, [0, "#6a3010"], [0.5, "#ffb47a"], [1, "#6a3010"]); g.fillRect(x - 1.6, y0 + 2, 3.2, h - 11); g.fillStyle = "#0c0a08"; rr(g, x - 2.6, y0 + 6 + (k % 2) * 4, 5.2, 4, 1); g.fill(); }
      a.lamps.push({ x: W - 9, y: H - 9 });
    },
    "relay-calculator": ({ g, x0, y0, w, h, a }) => {
      recess(g, x0, y0, w, h - 5);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) {
        const x = x0 + 2.5 + c * 11.4, y = y0 + 2 + r * 10.6;
        g.fillStyle = lin(g, x, 0, x + 8, 0, [0, "#5a2a0c"], [0.45, "#e0955a"], [1, "#4a2008"]); g.fillRect(x + 1.5, y + 2.4, 6, 5.6);
        g.fillStyle = "#c8d0d4"; g.fillRect(x + 1, y + 1, 7, 1.1);
        g.strokeStyle = "rgba(210,230,240,0.35)"; g.lineWidth = 0.6; rr(g, x, y, 9.6, 9.2, 1.2); g.stroke();
        a.lamps.push({ x: x + 8.6, y: y + 7.6 });
      }
    },
    "tube-accumulator": ({ g, x0, y0, w, h, a, bank }) => {
      recess(g, x0, y0, 15, h - 9);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 2; c++) { const x = x0 + 4.4 + c * 6.2, y = y0 + 4 + r * 6.1; g.fillStyle = "#3a1c0c"; g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); a.lamps.push({ x, y }); }
      bank(x0 + 18, y0, w - 18, h - 9, 4, 2);
    },
    "tube-multiplier": ({ g, x0, y0, w, h, a, bank }) => {
      recess(g, x0, y0, w, 9);
      for (let c = 0; c < 18; c++) { const x = x0 + 5 + c * 6.25; g.fillStyle = "#0c2a34"; g.beginPath(); g.arc(x, y0 + 4.5, 1.5, 0, TAU); g.fill(); a.lamps.push({ x, y: y0 + 4.5 }); }
      bank(x0, y0 + 12, w, h - 21, 8, 2);
    },
    "master-programmer": ({ g, W, H, y0, a }) => {
      for (let k = 0; k < 3; k++) { const cy = y0 + 11 + k * 21, r = 7.8; gaugeFace(g, W / 2, cy, r); a.dials.push({ x: W / 2, y: cy, r: r - 1.4 }); }
      a.lamps.push({ x: 10.5, y: H - 24 }, { x: W - 10.5, y: H - 24 });
    },
    "function-table": ({ g, W, H, x0, y0, w, h, a }) => {
      g.fillStyle = lin(g, 0, y0, 0, y0 + h, [0, "#e9dcba"], [1, "#b7a678"]); rr(g, x0, y0, w, h - 9, 2); g.fill(); g.strokeStyle = "#3a2c18"; g.lineWidth = 0.7; g.stroke();
      const n = noise(77);
      for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) { const x = x0 + 7.4 + c * 13.2, y = y0 + 6 + r * 10; g.fillStyle = "#4a3a22"; for (let q = 0; q < 8; q++) { const t = (q / 8) * TAU; g.fillRect(x + Math.cos(t) * 4.7 - 0.25, y + Math.sin(t) * 4.7 - 0.25, 0.5, 0.5); } knob(g, x, y, 3.4, n() * TAU); }
      a.lamps.push({ x: W / 2, y: H - 22 });
    },
    "mercury-delay-line": ({ g, W, H, x0, y0, w, h, a }) => {
      recess(g, x0, y0, w, h - 7);
      for (let k = 0; k < 2; k++) { const y = y0 + 2.4 + k * 9.6; cylinder(g, x0 + 6, y, w - 12, 7); for (const x of [x0 + 2, x0 + w - 10]) { g.fillStyle = brass(g, x, y, 8, 8); rr(g, x, y - 0.6, 8, 8.2, 1); g.fill(); } g.fillStyle = "rgba(8,14,18,0.85)"; rr(g, x0 + 16, y + 2, w - 32, 3, 1.5); g.fill(); a.mercury.push({ x: x0 + 17, y: y + 3.5, w: w - 34, h: 3 }); }
      a.lamps.push({ x: 11, y: H - 9.6 }, { x: W - 11, y: H - 9.6 });
    },
    "williams-tube": ({ g, H, x0, a }) => {
      const r = 13, cx = x0 + r + 3, cy = H / 2 - 2;
      g.fillStyle = brass(g, cx - r, cy - r, r * 2, r * 2); g.beginPath(); g.arc(cx, cy, r + 2, 0, TAU); g.fill();
      g.fillStyle = rad(g, cx - 3, cy - 4, r * 1.6, [0, "#1e4a30"], [0.6, "#0a2014"], [1, "#030a06"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.ellipse(cx - 4, cy - 6, 5, 2.4, -0.6, 0, TAU); g.fill();
      a.crt = { x: cx, y: cy, r };
      for (let k = 0; k < 3; k++) { knob(g, cx + r + 12 + k * 10, cy - 5, 3.6, k * 1.9 + 0.7); a.lamps.push({ x: cx + r + 12 + k * 10, y: cy + 5 }); }
    },
    "card-reader": ({ g, W, H, x0, y0, w, h, a }) => {
      recess(g, x0, y0, w, 25);
      for (let k = 6; k >= 0; k--) { g.fillStyle = k % 2 ? "#d9c89e" : "#f3e7c8"; g.fillRect(x0 + 3, y0 + 4 + k * 2.6, w - 6, 2.2); }
      g.fillStyle = "#3a2c18"; for (let k = 0; k < 9; k++) g.fillRect(x0 + 5 + ((k * 7) % 18), y0 + 4.6 + (k % 3) * 2.6, 1, 0.9);
      cylinder(g, x0 + 1, y0 + 28, w - 2, 4); recess(g, x0, y0 + 35, w, 25);
      a.cards = { x: x0 + 3, y: y0 + 36, w: w - 6, h: 21 }; a.lamps.push({ x: W - 11, y: H - 11 });
    },
    "ventilation-fan": ({ g, W, H, a }) => {
      const r = 15; shroud(g, W / 2, H / 2, r); a.fans.push({ x: W / 2, y: H / 2, r });
      g.fillStyle = "#9ad8ff"; g.beginPath(); g.moveTo(W - 3.6, H / 2); g.lineTo(W - 8.4, H / 2 - 4.6); g.lineTo(W - 8.4, H / 2 + 4.6); g.closePath(); g.fill();
    },
    "air-handler": ({ g, W, H, x0, y0, a }) => {
      const r = 24, cx = W - 36, cy = H / 2 - 4; shroud(g, cx, cy, r); a.fans.push({ x: cx, y: cy, r });
      for (let k = 0; k < 9; k++) { g.fillStyle = lin(g, 0, y0 + 2 + k * 7, 0, y0 + 7 + k * 7, [0, "#7d909b"], [1, "#1c252a"]); rr(g, x0 + 1, y0 + 2 + k * 7, 14, 4.6, 1); g.fill(); }
      a.lamps.push({ x: 11, y: H - 11 });
    },
  },
};

/** One large tube, dark and lit, for the title screen. */
export function bakeTube(): { dark: HTMLCanvasElement; lit: HTMLCanvasElement } {
  const [dark, g] = canvas(60, 120, 2, 50), [lit, l] = canvas(60, 120, 2, 50);
  tube(g, 8, 4, 44, 112); tubeLit(l, 8, 4, 44, 112);
  // pins and mica spacers read at this size
  g.fillStyle = "#c9a05a"; for (const x of [16, 25, 34, 43]) g.fillRect(x, 115, 2.4, 9);
  g.fillStyle = "rgba(230,225,205,0.35)"; g.fillRect(15, 33, 30, 1.6); g.fillRect(15, 82, 30, 1.6);
  return { dark, lit };
}
