import type { ArtAnchors } from "./look";

// Everything that turns, slides or types behind the second era's glass. Written once against a small pen, so the
// hall (Pixi) and the still pictures (canvas) show the same machine.

export interface Pen {
  circle(x: number, y: number, r: number): Pen;
  rect(x: number, y: number, w: number, h: number): Pen;
  poly(points: number[]): Pen;
  moveTo(x: number, y: number): Pen;
  lineTo(x: number, y: number): Pen;
  fill(style: { color: number; alpha?: number }): unknown;
  stroke(style: { width: number; color: number; alpha?: number; cap?: "round" | "butt" }): unknown;
}

const css = (c: number, a = 1) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;
/** The same calls on a 2D canvas. */
export function canvasPen(g: CanvasRenderingContext2D): Pen {
  let open = false;
  const start = () => { if (!open) { g.beginPath(); open = true; } };
  const pen: Pen = {
    circle(x, y, r) { start(); g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); return pen; },
    rect(x, y, w, h) { start(); g.rect(x, y, w, h); return pen; },
    poly(p) { start(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); return pen; },
    moveTo(x, y) { start(); g.moveTo(x, y); return pen; },
    lineTo(x, y) { start(); g.lineTo(x, y); return pen; },
    fill(s) { g.fillStyle = css(s.color, s.alpha); g.fill(); open = false; },
    stroke(s) { g.strokeStyle = css(s.color, s.alpha); g.lineWidth = s.width; g.lineCap = s.cap ?? "butt"; g.stroke(); open = false; },
  };
  return pen;
}

export interface Motion {
  time: number; // stands still while the game is paused
  turn: number; // angle of whatever rotates
  seed: number;
  on: boolean;
  busy: boolean; // moving data or computing right now
  left: number; // share of the tape still on the first reel
  random: boolean; // the arm jumps instead of creeping
  load: number; // 0..1, what the meters show
}
export const STILL: Motion = { time: 3.4, turn: 0.7, seed: 1, on: true, busy: true, left: 0.62, random: false, load: 0.6 };

/** a=64 b=32 c=16 d=8 e=4 f=2 g=1, for 0 to F */
const SEGMENTS = [126, 48, 109, 121, 51, 91, 95, 112, 127, 123, 119, 31, 78, 61, 79, 71];

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const moves = (a: ArtAnchors) => a.meters.length + a.cores.length + a.drums.length + a.reels.length + a.waves.length + a.pulses.length + a.glass.length + a.traces.length + a.lattices.length + a.pistons.length + a.mist.length > 0 || !!(a.matches || a.flow || a.platter || a.hex || a.paper || a.guard);

export function drawMotion(g: Pen, a: ArtAnchors, m: Motion) {
  const beat = Math.floor(m.time * 9);
  a.meters.forEach((q, i) => {
    const v = m.on ? (i ? 0.72 : Math.min(1, m.load)) + Math.sin(m.time * (3 + i) + m.seed) * 0.012 : 0, an = Math.PI * (1.18 + v * 0.64);
    g.moveTo(q.x, q.y).lineTo(q.x + Math.cos(an) * q.r * 0.86, q.y + Math.sin(an) * q.r * 1.02).stroke({ width: 0.9, color: 0x1a1f22, cap: "round" });
    g.circle(q.x, q.y, 1.3).fill({ color: 0x1a1f22 });
  });
  a.reels.forEach((r, i) => {
    const share = i ? 1 - m.left : m.left, wound = r.r * (0.46 + 0.48 * Math.sqrt(Math.max(0, share)));
    g.circle(r.x, r.y, wound).fill({ color: 0x5b3a28 });
    g.circle(r.x, r.y, wound - 0.5).stroke({ width: 0.8, color: 0xa87a58, alpha: 0.8 });
    g.circle(r.x, r.y, wound * 0.8).stroke({ width: 0.4, color: 0x2c1a10, alpha: 0.7 });
    g.circle(r.x, r.y, r.r - 0.5).stroke({ width: 0.8, color: 0xdfe8eb, alpha: 0.55 });
    // clear flange with three windows, so the turning reads from across the hall
    for (let k = 0; k < 3; k++) {
      const an = m.turn + (k * Math.PI * 2) / 3, c = Math.cos(an), s = Math.sin(an), q = r.r * 0.94;
      g.moveTo(r.x + c * r.r * 0.34, r.y + s * r.r * 0.34).lineTo(r.x + c * q, r.y + s * q).stroke({ width: 2, color: 0xe9f1f3, alpha: 0.62, cap: "round" });
    }
    g.circle(r.x, r.y, r.r * 0.36).fill({ color: 0xd3dde0 });
    g.circle(r.x, r.y, r.r * 0.2).fill({ color: i ? 0x2b5f78 : 0xb8402c });
    g.circle(r.x + Math.cos(m.turn) * r.r * 0.27, r.y + Math.sin(m.turn) * r.r * 0.27, 0.9).fill({ color: 0x27323a });
  });
  if (a.reels.length === 2) {
    const [p, q] = a.reels, x = p.x + p.r * 0.9;
    g.moveTo(p.x + p.r * 0.8, p.y + p.r * 0.5).lineTo(x - 2, (p.y + q.y) / 2 - 2).lineTo(p.x, (p.y + q.y) / 2).lineTo(x - 2, (p.y + q.y) / 2 + 2).lineTo(q.x + q.r * 0.8, q.y - q.r * 0.5).stroke({ width: 0.9, color: 0x8a5c40, alpha: 0.95 });
  }
  if (a.platter) {
    const { x, y, r } = a.platter;
    for (const o of [0, Math.PI]) {
      const wedge = (w: number, alpha: number) => { const p = [x, y]; for (let k = 0; k <= 6; k++) { const an = m.turn + o - w / 2 + (w * k) / 6; p.push(x + Math.cos(an) * r * 0.97, y + Math.sin(an) * r * 0.97); } g.poly(p).fill({ color: 0xffe9d0, alpha }); };
      wedge(0.7, 0.1); wedge(0.3, 0.16);
    }
    const hub = r * 0.257;
    g.circle(x, y, hub).fill({ color: 0xb7c3c7 });
    for (const o of [0, 2.1, 4.2]) g.circle(x + Math.cos(m.turn + o) * hub * 0.64, y + Math.sin(m.turn + o) * hub * 0.64, hub * 0.14).fill({ color: 0x2a363b });
    const at = !m.busy ? 0.95 : m.random ? 0.38 + 0.56 * hash(Math.floor(m.time * 5) + m.seed) : 0.42 + 0.5 * Math.abs(((m.time * 0.09 + m.seed) % 2) - 1);
    const bx = x + r * 1.03, by = y + r * 0.86, an = Math.PI * 0.21, tx = x + Math.cos(an) * r * at, ty = y + Math.sin(an) * r * at;
    const k = Math.min(1, r / 24);
    g.moveTo(bx, by).lineTo(tx, ty).stroke({ width: 3.2 * k, color: 0x141b1e, alpha: 0.6, cap: "round" });
    g.moveTo(bx, by - 0.8).lineTo(tx, ty - 0.8).stroke({ width: 2 * k, color: a.platter.bright ? 0x39444a : 0xe6eef0, cap: "round" });
    g.circle(tx, ty - 0.8, 1.9 * k).fill({ color: m.busy ? 0x8dffb8 : 0x7f8c90 });
  }
  for (const d of a.drums) for (let k = 0; k < 26; k++) {
    const p = (hash(k + 3) + m.turn * 0.16) % 1, y = d.y + d.h * (0.5 - 0.5 * Math.cos(p * Math.PI)), len = 2 + hash(k * 7) * 9;
    g.rect(d.x + hash(k * 3 + 1) * (d.w - len), y, len, 0.7).fill({ color: k % 5 ? 0x2a150a : 0xffcf9e, alpha: 0.75 * Math.sin(p * Math.PI) });
  }
  for (const [i, c] of a.cores.entries()) if (m.on) for (let k = 0; k < (m.busy ? 11 : 3); k++) {
    const h = hash((m.busy ? beat : Math.floor(m.time)) * 3.7 + k * 11.3 + i * 5.1 + m.seed), q = Math.floor(h * c.cols * c.rows), x = c.x + (q % c.cols) * c.dx, y = c.y + Math.floor(q / c.cols) * c.dy;
    g.circle(x, y, 2.4).fill({ color: 0xb79bff, alpha: 0.3 }); g.circle(x, y, 1).fill({ color: 0xfff0ff });
  }
  if (a.flow) {
    // one character per row, six bits across
    const f = a.flow, step = 3.6, rows = Math.floor(f.h / step), sh = m.busy ? (m.time * 7) % 1 : 0, base = Math.floor(m.time * 7);
    if (m.on) for (let r = 0; r < rows; r++) for (let b = 0; b < 6; b++) {
      const lit = m.busy && hash((base - r) * 6.13 + b * 1.7 + m.seed) > 0.45, y = f.y + (r + sh) * step + 0.6;
      if (y > f.y + f.h - 1.6) continue;
      g.rect(f.x + (b + 0.18) * (f.w / 6), y, (f.w / 6) * 0.64, 1.7).fill({ color: lit ? 0x9dffd0 : 0x1f4a3c, alpha: lit ? 0.95 : 0.8 });
    }
  }
  for (const [i, q] of a.traces.entries()) if (m.on) {
    // a shaped pulse, a chirp, and the echo that comes back
    const n = 26, amp = q.h * 0.42, mid = q.y + q.h / 2, ph = m.time * (m.busy ? 5 : 0.6) + m.seed;
    for (let k = 0; k <= n; k++) { const u = k / n, bell = Math.exp(-(((u - 0.5) / 0.2) ** 2)), v = q.kind === 0 ? bell * Math.sin(u * 40 - ph * 2) : q.kind === 1 ? 0.8 * Math.sin(u * u * 34 + ph) : Math.exp(-u * 3) * Math.sin(u * 32 - ph * 1.4), x = q.x + u * q.w, y = mid - v * amp * (m.busy ? 1 : 0.35); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke({ width: 0.8, color: [0xb79bff, 0x8ad0ff, 0x8effc8][i % 3], alpha: 0.95 });
  }
  for (const q of a.lattices) {
    // qubits stay dark; the checks between them light up in pairs where an error passed
    const dx = q.w / q.cols, dy = q.h / q.rows, round = Math.floor(m.time * (m.busy ? 5 : 0.7));
    for (let x = 0; x < q.cols; x++) for (let y = 0; y < q.rows; y++) {
      const check = (x + y) % 2 === 1, pair = hash(round * 3.1 + Math.floor((x + y * q.cols) / 2) * 7.7 + m.seed) > (m.busy ? 0.9 : 0.97), cx = q.x + (x + 0.5) * dx, cy = q.y + (y + 0.5) * dy;
      if (check) g.rect(cx - dx * 0.32, cy - dy * 0.32, dx * 0.64, dy * 0.64).fill({ color: m.on && pair ? 0xff7ad0 : 0x2b4a78, alpha: m.on ? 1 : 0.5 });
      else g.circle(cx, cy, Math.min(dx, dy) * 0.28).fill({ color: m.on ? 0x9ad8ff : 0x3a5070, alpha: 0.85 });
    }
  }
  if (a.matches && m.on) for (let k = 0; k < (m.busy ? 5 : 1); k++) {
    const p = a.matches, beatNow = Math.floor(m.time * 3 + k * 0.37), i = Math.floor(hash(beatNow * 5.3 + k * 9.1 + m.seed) * p.length), j = [i + 1, i + 4, i + 5].find((q) => q < p.length && Math.hypot(p[q][0] - p[i][0], p[q][1] - p[i][1]) < 11), fade = 1 - ((m.time * 3 + k * 0.37) % 1);
    if (j === undefined) continue;
    g.moveTo(p[i][0], p[i][1]).lineTo(p[j][0], p[j][1]).stroke({ width: 1.3, color: 0xffe07a, alpha: fade, cap: "round" });
    for (const q of [p[i], p[j]]) { g.circle(q[0], q[1], 2.6).fill({ color: 0xffc24a, alpha: 0.35 * fade }); g.circle(q[0], q[1], 1.4).fill({ color: 0xfff4d0, alpha: fade }); }
  }
  for (const [i, q] of a.pistons.entries()) {
    const at = 0.5 + 0.5 * Math.sin((m.on ? m.time * 7 : 0) + i * Math.PI), y = q.y + at * (q.h - 9);
    g.rect(q.x + q.w / 2 - 0.9, q.y, 1.8, y - q.y + 2).fill({ color: 0xcdd6f0 }); g.rect(q.x, y, q.w, 9).fill({ color: 0x8c98c0 }); g.rect(q.x, y, q.w, 1.4).fill({ color: 0xffffff, alpha: 0.85 }); g.rect(q.x, y + 6.6, q.w, 1).fill({ color: 0x2a2f4a });
  }
  for (const q of a.mist) if (m.on) for (let k = 0; k < 9; k++) {
    const an = m.turn * 0.09 + k * 0.7 + m.seed, r = q.r * (0.3 + 0.7 * hash(k * 3.3)), b = 3.2 + hash(k) * 4;
    g.circle(q.x + Math.cos(an) * r, q.y + Math.sin(an) * r, b).fill({ color: 0xdfe8ff, alpha: 0.10 + 0.05 * Math.sin(m.time * 0.8 + k) });
  }
  // numbers enter a matrix chip at one corner and are multiplied on the way to the other
  for (const [i, w] of a.waves.entries()) if (m.on) {
    const c = w.s / w.n, front = m.busy ? (m.time * 9 + i * 5) % (w.n * 2 + 5) : -9;
    for (let x = 0; x < w.n; x++) for (let y = 0; y < w.n; y++) {
      const behind = front - x - y;
      if (behind < 0 || behind > 5) continue;
      g.rect(w.x + x * c + c * 0.16, w.y + y * c + c * 0.16, c * 0.68, c * 0.68).fill({ color: behind < 1 ? 0xf2fffb : 0x4fffe0, alpha: 1 - behind / 5.4 });
    }
  }
  a.pulses.forEach((p, i) => {
    if (!m.on) return;
    const at = (m.time * (m.busy ? 1.5 : 0.25) + i * 0.27) % 1, [x0, y0, x1, y1] = p.pts, q = (k: number) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    const [ax, ay] = q(Math.max(0, at - 0.22)), [bx, by] = q(at);
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 1.5, color: p.color, alpha: 0.9, cap: "round" }); g.circle(bx, by, 1.3).fill({ color: 0xffffff });
  });
  for (const p of a.glass) {
    g.rect(p.x, p.y, p.w, p.h).fill({ color: p.hot ? 0xff9a5c : 0x37d8c0, alpha: m.on ? 0.9 : 0.35 });
    if (m.on) for (let k = 0; k < 4; k++) { const at = (k / 4 + m.time * (m.busy ? 0.9 : 0.35)) % 1; g.circle(p.x + 1 + at * (p.w - 2), p.y + p.h * (0.35 + 0.35 * hash(k + 2)), 0.7).fill({ color: 0xffffff, alpha: 0.85 * Math.sin(at * Math.PI) }); }
  }
  if (a.hex) {
    // what the start-up test found, then whatever is on the bus
    const { x, y, w, h } = a.hex, v = m.busy ? Math.floor(hash(Math.floor(m.time * 6) + m.seed) * 256) : 0xaa;
    [v >> 4, v & 15].forEach((digit, i) => {
      const dx = x + i * (w / 2) + 1.6, dw = w / 2 - 3.4, mid = y + h / 2, lit = SEGMENTS[digit], bar = (on: number, px: number, py: number, bw: number, bh: number) => g.rect(px, py, bw, bh).fill({ color: on && m.on ? 0xff4a34 : 0x3a120c, alpha: on && m.on ? 1 : 0.55 });
      bar(lit & 64, dx + 0.8, y, dw - 1.6, 1.3); bar(lit & 1, dx + 0.8, mid - 0.65, dw - 1.6, 1.3); bar(lit & 8, dx + 0.8, y + h - 1.3, dw - 1.6, 1.3);
      bar(lit & 2, dx, y + 0.8, 1.3, h / 2 - 1.2); bar(lit & 32, dx + dw - 1.3, y + 0.8, 1.3, h / 2 - 1.2); bar(lit & 4, dx, mid + 0.4, 1.3, h / 2 - 1.2); bar(lit & 16, dx + dw - 1.3, mid + 0.4, 1.3, h / 2 - 1.2);
    });
  }
  if (a.paper) {
    const p = a.paper, line = Math.floor(m.time * (m.busy ? 1.6 : 0)) + Math.floor(m.seed), grow = m.busy ? (m.time * 1.6) % 1 : 1, rows = Math.floor(p.h / 2.1);
    for (let r = 0; r < rows; r++) g.rect(p.x + 1.4, p.y + p.h - 2 - r * 2.1, (p.w - 2.8) * (0.35 + 0.65 * hash(line - r)) * (r ? 1 : grow), 0.8).fill({ color: 0x3c4a52, alpha: 0.85 });
  }
  if (a.guard) {
    const { x, y, r } = a.guard;
    for (const k of [0.4, 0.7, 0.97]) g.circle(x, y, r * k).stroke({ width: 1.1, color: 0xc6d2d6, alpha: 0.75 });
    for (let k = 0; k < 4; k++) { const an = (k * Math.PI) / 4; g.moveTo(x - Math.cos(an) * r, y - Math.sin(an) * r).lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r).stroke({ width: 0.9, color: 0xc6d2d6, alpha: 0.6 }); }
  }
}
