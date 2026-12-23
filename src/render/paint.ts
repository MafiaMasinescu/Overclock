// Brushes shared by every era: gradients, screws, recesses, gauges, and the size of the grid.

export const PAL = {
  brass: 0x8a6a3a, brassHi: 0xc9a05a, amber: 0xffb000, amberSoft: 0xffd27a,
  cyan: 0x4fd8ff, orange: 0xff7a1a, red: 0xff3b3b, green: 0x6dff9c, violet: 0xb07cff, gray: 0x6b6458, ice: 0x9ad8ff,
};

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

export function recess(g: G, x: number, y: number, w: number, h: number, r = 2.5, fill = "#0a0908") {
  g.fillStyle = fill; rr(g, x, y, w, h, r); g.fill();
  g.save(); g.clip();
  g.strokeStyle = "rgba(0,0,0,0.9)"; g.lineWidth = 3; g.shadowColor = "#000"; g.shadowBlur = 4 * BAKE; g.shadowOffsetY = 1.5 * BAKE;
  rr(g, x - 1, y - 1, w + 2, h + 2, r); g.stroke(); g.restore();
  g.strokeStyle = "rgba(255,225,170,0.16)"; g.lineWidth = 0.7;
  g.beginPath(); g.moveTo(x + r, y + h + 0.3); g.lineTo(x + w - r, y + h + 0.3); g.stroke();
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
export function shroud(g: G, cx: number, cy: number, r: number) {
  g.fillStyle = lin(g, cx - r, cy - r, cx + r, cy + r, [0, "#8ea2ad"], [0.5, "#38454d"], [1, "#6d7f89"]); g.beginPath(); g.arc(cx, cy, r + 2.4, 0, TAU); g.fill();
  g.fillStyle = rad(g, cx, cy, r, [0, "#151a1d"], [1, "#050607"]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
}
