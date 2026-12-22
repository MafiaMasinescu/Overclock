import { MODULE_MAP } from "../sim/content";

// Module artwork painted once per definition onto a high-resolution canvas, then reused as a sprite.
// The unlit cabinet and its glow are separate layers so tubes can warm up, flicker and light the room.

export const PAL = {
  brass: 0x8a6a3a, brassHi: 0xc9a05a, amber: 0xffb000, amberSoft: 0xffd27a,
  cyan: 0x4fd8ff, orange: 0xff7a1a, red: 0xff3b3b, green: 0x6dff9c, violet: 0xb07cff, gray: 0x6b6458, ice: 0x9ad8ff,
};

export interface ArtAnchors {
  lamps: { x: number; y: number }[];
  fans: { x: number; y: number; r: number }[];
  dials: { x: number; y: number; r: number }[];
  crt: { x: number; y: number; r: number } | null;
  mercury: { x: number; y: number; w: number; h: number }[];
  cards: { x: number; y: number; w: number; h: number } | null;
}
export interface BakedModule { body: HTMLCanvasElement; lit: HTMLCanvasElement[]; anchors: ArtAnchors }

export const TILE = 44;
/** Texture pixels per tile pixel, and the margin left around a cabinet for its shadow and halo. */
export const BAKE = 3;
export const PAD = 14;

export function categoryColor(cat: string): number {
  switch (cat) {
    case "power": return PAL.orange;
    case "compute": return PAL.cyan;
    case "control": return PAL.amber;
    case "memory": return PAL.violet;
    case "io": return PAL.green;
    case "cooling": return PAL.ice;
  }
  return PAL.gray;
}

const CODES: Record<string, string> = {
  "mains-feed": "TX-12", "distribution-panel": "BUS", "relay-calculator": "RELAY", "tube-accumulator": "ACCUM", "tube-multiplier": "MULT",
  "master-programmer": "PROG", "function-table": "F-TBL", "mercury-delay-line": "Hg LINE", "williams-tube": "CRT MEM", "card-reader": "CARDS",
  "ventilation-fan": "", "air-handler": "AIR",
};

const ENAMEL: Record<string, [string, string]> = {
  power: ["#5a3a24", "#2a1a10"], compute: ["#3d4245", "#1a1d1f"], control: ["#54402c", "#271b11"],
  memory: ["#443a50", "#1f1a27"], io: ["#36493c", "#18221c"], cooling: ["#3c4b55", "#1b2329"],
};

export type G = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

export function rr(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
export function lin(g: G, x0: number, y0: number, x1: number, y1: number, ...stops: [number, string][]) {
  const l = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) l.addColorStop(o, c);
  return l;
}
export function rad(g: G, x: number, y: number, r: number, ...stops: [number, string][]) {
  const l = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) l.addColorStop(o, c);
  return l;
}
/** Small repeatable noise so every bake looks the same. */
export function noise(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export function canvas(w: number, h: number, scale: number, pad: number): [HTMLCanvasElement, G] {
  const c = document.createElement("canvas");
  c.width = Math.ceil((w + pad * 2) * scale); c.height = Math.ceil((h + pad * 2) * scale);
  const g = c.getContext("2d")!;
  g.scale(scale, scale); g.translate(pad, pad);
  return [c, g];
}

export const brass = (g: G, x: number, y: number, w: number, h: number) => lin(g, x, y, x + w, y + h, [0, "#f0d294"], [0.25, "#b98a48"], [0.55, "#7a5628"], [0.8, "#c9a05a"], [1, "#5e4220"]);

export function screw(g: G, x: number, y: number, a: number) {
  g.fillStyle = rad(g, x - 0.5, y - 0.5, 2.4, [0, "#e8cf9a"], [1, "#6a4c24"]);
  g.beginPath(); g.arc(x, y, 1.7, 0, TAU); g.fill();
  g.strokeStyle = "#2a1c0c"; g.lineWidth = 0.6;
  g.beginPath(); g.moveTo(x - Math.cos(a) * 1.3, y - Math.sin(a) * 1.3); g.lineTo(x + Math.cos(a) * 1.3, y + Math.sin(a) * 1.3); g.stroke();
}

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

export function recess(g: G, x: number, y: number, w: number, h: number, r = 2.5, fill = "#0a0908") {
  g.fillStyle = fill; rr(g, x, y, w, h, r); g.fill();
  g.save(); g.clip();
  g.strokeStyle = "rgba(0,0,0,0.9)"; g.lineWidth = 3; g.shadowColor = "#000"; g.shadowBlur = 4 * BAKE; g.shadowOffsetY = 1.5 * BAKE;
  rr(g, x - 1, y - 1, w + 2, h + 2, r); g.stroke(); g.restore();
  g.strokeStyle = "rgba(255,225,170,0.16)"; g.lineWidth = 0.7;
  g.beginPath(); g.moveTo(x + r, y + h + 0.3); g.lineTo(x + w - r, y + h + 0.3); g.stroke();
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

export function gaugeFace(g: G, cx: number, cy: number, r: number) {
  g.fillStyle = brass(g, cx - r, cy - r, r * 2, r * 2); g.beginPath(); g.arc(cx, cy, r + 1.8, 0, TAU); g.fill();
  g.fillStyle = rad(g, cx - r * 0.3, cy - r * 0.4, r * 1.7, [0, "#f7ecd0"], [0.7, "#d9c79c"], [1, "#a48f62"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  g.strokeStyle = "#2a2014"; g.lineWidth = 0.5;
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, k = i % 5 ? 0.84 : 0.72; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k); g.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94); g.stroke(); }
}
export function knob(g: G, cx: number, cy: number, r: number, a: number) {
  g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.arc(cx + 0.4, cy + 1, r + 0.4, 0, TAU); g.fill();
  g.fillStyle = rad(g, cx - r * 0.4, cy - r * 0.5, r * 1.8, [0, "#6a5f55"], [0.5, "#26201b"], [1, "#0c0a08"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  g.strokeStyle = "#f4e6c4"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); g.stroke();
}
export function cylinder(g: G, x: number, y: number, w: number, h: number) {
  g.fillStyle = lin(g, 0, y, 0, y + h, [0, "#2c3338"], [0.2, "#aebcc4"], [0.35, "#dfe8ec"], [0.6, "#6a757c"], [1, "#1c2124"]); rr(g, x, y, w, h, h / 2); g.fill();
}
function shroud(g: G, cx: number, cy: number, r: number) {
  g.fillStyle = lin(g, cx - r, cy - r, cx + r, cy + r, [0, "#8ea2ad"], [0.5, "#38454d"], [1, "#6d7f89"]); g.beginPath(); g.arc(cx, cy, r + 2.4, 0, TAU); g.fill();
  g.fillStyle = rad(g, cx, cy, r, [0, "#151a1d"], [1, "#050607"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
}

const cache = new Map<string, BakedModule>();

export function bakeModule(defId: string): BakedModule {
  const hit = cache.get(defId);
  if (hit) return hit;
  const def = MODULE_MAP[defId], W = def.w * TILE, H = def.h * TILE;
  const [body, g] = canvas(W, H, BAKE, PAD);
  const lits = [0, 1, 2].map(() => canvas(W, H, BAKE, PAD));
  const a: ArtAnchors = { lamps: [], fans: [], dials: [], crt: null, mercury: [], cards: null };
  let tubes = 0;
  cabinet(g, W, H, def.category, CODES[defId] ?? "");
  const x0 = 8, y0 = 8, w = W - 16, h = H - 16;
  const bank = (x: number, y: number, bw: number, bh: number, cols: number, rows: number) => {
    recess(g, x, y, bw, bh);
    const cw = bw / cols, ch = bh / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const tw = Math.min(cw * 0.72, ch * 0.46), th = ch * 0.88, tx = x + (c + 0.5) * cw - tw / 2, ty = y + (r + 0.5) * ch - th / 2;
      tube(g, tx, ty, tw, th);
      tubeLit(lits[(tubes++ * 2) % 3][1], tx, ty, tw, th);
    }
  };
  switch (defId) {
    case "mains-feed": {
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
      break;
    }
    case "distribution-panel": {
      recess(g, x0, y0, w, h - 6, 2, "#1c1f20");
      for (let k = 0; k < 3; k++) { const x = x0 + 5 + k * 9; g.fillStyle = lin(g, x - 2, 0, x + 2, 0, [0, "#6a3010"], [0.5, "#ffb47a"], [1, "#6a3010"]); g.fillRect(x - 1.6, y0 + 2, 3.2, h - 11); g.fillStyle = "#0c0a08"; rr(g, x - 2.6, y0 + 6 + (k % 2) * 4, 5.2, 4, 1); g.fill(); }
      a.lamps.push({ x: W - 9, y: H - 9 });
      break;
    }
    case "relay-calculator": {
      recess(g, x0, y0, w, h - 5);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) {
        const x = x0 + 2.5 + c * 11.4, y = y0 + 2 + r * 10.6;
        g.fillStyle = lin(g, x, 0, x + 8, 0, [0, "#5a2a0c"], [0.45, "#e0955a"], [1, "#4a2008"]); g.fillRect(x + 1.5, y + 2.4, 6, 5.6);
        g.fillStyle = "#c8d0d4"; g.fillRect(x + 1, y + 1, 7, 1.1);
        g.strokeStyle = "rgba(210,230,240,0.35)"; g.lineWidth = 0.6; rr(g, x, y, 9.6, 9.2, 1.2); g.stroke();
        a.lamps.push({ x: x + 8.6, y: y + 7.6 });
      }
      break;
    }
    case "tube-accumulator": {
      recess(g, x0, y0, 15, h - 9);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 2; c++) { const x = x0 + 4.4 + c * 6.2, y = y0 + 4 + r * 6.1; g.fillStyle = "#3a1c0c"; g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); a.lamps.push({ x, y }); }
      bank(x0 + 18, y0, w - 18, h - 9, 4, 2);
      break;
    }
    case "tube-multiplier": {
      recess(g, x0, y0, w, 9);
      for (let c = 0; c < 18; c++) { const x = x0 + 5 + c * 6.25; g.fillStyle = "#0c2a34"; g.beginPath(); g.arc(x, y0 + 4.5, 1.5, 0, TAU); g.fill(); a.lamps.push({ x, y: y0 + 4.5 }); }
      bank(x0, y0 + 12, w, h - 21, 8, 2);
      break;
    }
    case "master-programmer": {
      for (let k = 0; k < 3; k++) { const cy = y0 + 11 + k * 21, r = 7.8; gaugeFace(g, W / 2, cy, r); a.dials.push({ x: W / 2, y: cy, r: r - 1.4 }); }
      a.lamps.push({ x: 10.5, y: H - 24 }, { x: W - 10.5, y: H - 24 });
      break;
    }
    case "function-table": {
      g.fillStyle = lin(g, 0, y0, 0, y0 + h, [0, "#e9dcba"], [1, "#b7a678"]); rr(g, x0, y0, w, h - 9, 2); g.fill(); g.strokeStyle = "#3a2c18"; g.lineWidth = 0.7; g.stroke();
      const n = noise(77);
      for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) { const x = x0 + 7.4 + c * 13.2, y = y0 + 6 + r * 10; g.fillStyle = "#4a3a22"; for (let q = 0; q < 8; q++) { const t = (q / 8) * TAU; g.fillRect(x + Math.cos(t) * 4.7 - 0.25, y + Math.sin(t) * 4.7 - 0.25, 0.5, 0.5); } knob(g, x, y, 3.4, n() * TAU); }
      a.lamps.push({ x: W / 2, y: H - 22 });
      break;
    }
    case "mercury-delay-line": {
      recess(g, x0, y0, w, h - 7);
      for (let k = 0; k < 2; k++) { const y = y0 + 2.4 + k * 9.6; cylinder(g, x0 + 6, y, w - 12, 7); for (const x of [x0 + 2, x0 + w - 10]) { g.fillStyle = brass(g, x, y, 8, 8); rr(g, x, y - 0.6, 8, 8.2, 1); g.fill(); } g.fillStyle = "rgba(8,14,18,0.85)"; rr(g, x0 + 16, y + 2, w - 32, 3, 1.5); g.fill(); a.mercury.push({ x: x0 + 17, y: y + 3.5, w: w - 34, h: 3 }); }
      a.lamps.push({ x: 11, y: H - 9.6 }, { x: W - 11, y: H - 9.6 });
      break;
    }
    case "williams-tube": {
      const r = 13, cx = x0 + r + 3, cy = H / 2 - 2;
      g.fillStyle = brass(g, cx - r, cy - r, r * 2, r * 2); g.beginPath(); g.arc(cx, cy, r + 2, 0, TAU); g.fill();
      g.fillStyle = rad(g, cx - 3, cy - 4, r * 1.6, [0, "#1e4a30"], [0.6, "#0a2014"], [1, "#030a06"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.ellipse(cx - 4, cy - 6, 5, 2.4, -0.6, 0, TAU); g.fill();
      a.crt = { x: cx, y: cy, r };
      for (let k = 0; k < 3; k++) { knob(g, cx + r + 12 + k * 10, cy - 5, 3.6, k * 1.9 + 0.7); a.lamps.push({ x: cx + r + 12 + k * 10, y: cy + 5 }); }
      break;
    }
    case "card-reader": {
      recess(g, x0, y0, w, 25);
      for (let k = 6; k >= 0; k--) { g.fillStyle = k % 2 ? "#d9c89e" : "#f3e7c8"; g.fillRect(x0 + 3, y0 + 4 + k * 2.6, w - 6, 2.2); }
      g.fillStyle = "#3a2c18"; for (let k = 0; k < 9; k++) g.fillRect(x0 + 5 + ((k * 7) % 18), y0 + 4.6 + (k % 3) * 2.6, 1, 0.9);
      cylinder(g, x0 + 1, y0 + 28, w - 2, 4); recess(g, x0, y0 + 35, w, 25);
      a.cards = { x: x0 + 3, y: y0 + 36, w: w - 6, h: 21 }; a.lamps.push({ x: W - 11, y: H - 11 });
      break;
    }
    case "ventilation-fan": {
      const r = 15; shroud(g, W / 2, H / 2, r); a.fans.push({ x: W / 2, y: H / 2, r });
      g.fillStyle = "#9ad8ff"; g.beginPath(); g.moveTo(W - 3.6, H / 2); g.lineTo(W - 8.4, H / 2 - 4.6); g.lineTo(W - 8.4, H / 2 + 4.6); g.closePath(); g.fill();
      break;
    }
    case "air-handler": {
      const r = 24, cx = W - 36, cy = H / 2 - 4; shroud(g, cx, cy, r); a.fans.push({ x: cx, y: cy, r });
      for (let k = 0; k < 9; k++) { g.fillStyle = lin(g, 0, y0 + 2 + k * 7, 0, y0 + 7 + k * 7, [0, "#7d909b"], [1, "#1c252a"]); rr(g, x0 + 1, y0 + 2 + k * 7, 14, 4.6, 1); g.fill(); }
      a.lamps.push({ x: 11, y: H - 11 });
      break;
    }
  }
  const out = { body, lit: tubes ? lits.map((l) => l[0]) : [], anchors: a };
  cache.set(defId, out);
  return out;
}

/** One large tube, dark and lit, for the title screen. */
export function bakeTube(): { dark: HTMLCanvasElement; lit: HTMLCanvasElement } {
  const [dark, g] = canvas(60, 120, 2, 50), [lit, l] = canvas(60, 120, 2, 50);
  tube(g, 8, 4, 44, 112); tubeLit(l, 8, 4, 44, 112);
  // pins and mica spacers read at this size
  g.fillStyle = "#c9a05a"; for (const x of [16, 25, 34, 43]) g.fillRect(x, 115, 2.4, 9);
  g.fillStyle = "rgba(230,225,205,0.35)"; g.fillRect(15, 33, 30, 1.6); g.fillRect(15, 82, 30, 1.6);
  return { dark, lit };
}

/** Fan rotor, spun as its own sprite. Radius 50 texture pixels. */
export function bakeRotor(): HTMLCanvasElement {
  const [c, g] = canvas(100, 100, 1, 0);
  g.translate(50, 50);
  for (let b = 0; b < 5; b++) {
    g.rotate(TAU / 5);
    g.fillStyle = lin(g, 0, -12, 46, 14, [0, "#e4f2fa"], [0.5, "#7f98a6"], [1, "#35454f"]);
    g.beginPath(); g.moveTo(7, -4); g.quadraticCurveTo(26, -20, 46, -10); g.quadraticCurveTo(48, 6, 40, 12); g.quadraticCurveTo(22, 4, 7, 5); g.fill();
  }
  g.fillStyle = rad(g, -3, -3, 14, [0, "#ffe9b8"], [0.6, "#b98a48"], [1, "#4a3418"]); g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill();
  return c;
}

const pictures = new Map<string, HTMLCanvasElement>();

/** Finished picture of a module, running: cabinet, glow, rotors, hands and screen. Includes the PAD margin. */
export function modulePicture(defId: string): HTMLCanvasElement {
  const hit = pictures.get(defId);
  if (hit) return hit;
  const b = bakeModule(defId), n = b.anchors;
  const c = document.createElement("canvas"); c.width = b.body.width; c.height = b.body.height;
  const g = c.getContext("2d")!;
  g.drawImage(b.body, 0, 0);
  g.globalCompositeOperation = "lighter";
  for (const l of b.lit) g.drawImage(l, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.scale(BAKE, BAKE); g.translate(PAD, PAD);
  if (n.fans.length) { const rotor = bakeRotor(); for (const f of n.fans) g.drawImage(rotor, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
  g.strokeStyle = "#a8321e"; g.lineWidth = 1.4; g.lineCap = "round";
  n.dials.forEach((d, i) => { g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x + Math.cos(i * 2 - 0.8) * d.r, d.y + Math.sin(i * 2 - 0.8) * d.r); g.stroke(); });
  if (n.crt) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const dx = (x - 3.5) * n.crt.r * 0.17, dy = (y - 3.5) * n.crt.r * 0.17; if (Math.hypot(dx, dy) < n.crt.r * 0.84 && (x * 5 + y * 3) % 4) { g.fillStyle = "#8dffb8"; g.beginPath(); g.arc(n.crt.x + dx, n.crt.y + dy, 0.9, 0, TAU); g.fill(); } }
  pictures.set(defId, c);
  return c;
}

/** Catalogue and inspector image, trimmed to the cabinet. */
export function moduleThumb(defId: string): string {
  const c = modulePicture(defId), m = (PAD - 3) * BAKE, out = document.createElement("canvas");
  out.width = c.width - m * 2; out.height = c.height - m * 2;
  out.getContext("2d")!.drawImage(c, -m, -m);
  return out.toDataURL();
}
