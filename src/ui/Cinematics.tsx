import { useEffect, useMemo, useRef, useState } from "react";
import { bakeTube } from "../render/looks/tube";
import { noise, TAU } from "../render/paint";
import { t, getLang } from "../i18n";
import { fmtCash, fmtCompactCash, fmtDuration, fmtFlops, fmtW } from "../sim/format";
import { useClient } from "./hooks";
import type { GameClient } from "../app/client";
import type { Layout } from "../sim/types";
import { audio } from "../audio/audio";
import { ERAS, nextEra } from "../sim/content";
import { drawExhibit } from "./Meta";

/** Full-screen canvas animation loop helper. */
export function useCanvasLoop(draw: (g: CanvasRenderingContext2D, w: number, h: number, time: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(g, w, h, (performance.now() - t0) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

const exhibit = (layout?: Layout) => {
  const cv = document.createElement("canvas"); cv.width = 1200; cv.height = 800;
  if (layout) drawExhibit(cv.getContext("2d")!, layout, "mainframe", 1200, 800);
  return cv;
};

/** The player's last hall shrinks until it is the die of a chip. */
function drawChip(g: CanvasRenderingContext2D, w: number, h: number, tt: number, hall: HTMLCanvasElement) {
  const ease = (a: number, b: number) => { const k = Math.max(0, Math.min(1, (tt - a) / (b - a))); return k * k * (3 - 2 * k); };
  g.fillStyle = "#020406"; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * (0.42 - 0.215 * ease(1.2, 3.6)), shrink = ease(0.4, 3.4), pack = ease(3, 4.2), die = 66;
  const iw = Math.max(w, h * 1.5) * (1 - shrink) + die * 1.5 * shrink, ih = iw / 1.5;
  const halo = g.createRadialGradient(cx, cy, 0, cx, cy, h * 0.5); halo.addColorStop(0, `rgba(120,210,255,${0.28 * pack})`); halo.addColorStop(1, "rgba(60,150,200,0)"); g.fillStyle = halo; g.fillRect(0, 0, w, h);
  if (pack > 0) {
    g.save(); g.globalAlpha = pack; g.translate(cx, cy);
    for (let i = 0; i < 8; i++) for (const side of [-1, 1]) {
      const x = -118 + i * 33.7, y = side * 58; g.fillStyle = "#6f4f1c"; g.fillRect(x - 5, side > 0 ? y : y - 27 * pack, 10, 27 * pack);
      const gold = g.createLinearGradient(x - 5, 0, x + 5, 0); gold.addColorStop(0, "#9a6f2a"); gold.addColorStop(0.45, "#ffe9a8"); gold.addColorStop(1, "#a87a30"); g.fillStyle = gold; g.fillRect(x - 4, side > 0 ? y : y - 25 * pack, 8, 25 * pack);
    }
    g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 24; g.shadowOffsetY = 10;
    const body = g.createLinearGradient(-140, -60, 140, 60); body.addColorStop(0, "#f2f0ea"); body.addColorStop(0.5, "#cfccc4"); body.addColorStop(1, "#a5a29a"); g.fillStyle = body; g.beginPath(); g.roundRect(-140, -60, 280, 120, 7); g.fill(); g.shadowColor = "transparent";
    g.strokeStyle = "#c99b3e"; g.lineWidth = 3; g.strokeRect(-die * 0.75 - 9, -die / 2 - 9, die * 1.5 + 18, die + 18);
    g.strokeStyle = "rgba(200,155,62,0.75)"; g.lineWidth = 1.3; for (let i = 0; i < 8; i++) for (const side of [-1, 1]) { const x = -118 + i * 33.7; g.beginPath(); g.moveTo(x, side * 58); g.lineTo(x * 0.92, side * 50); g.lineTo(x * 0.42, side * 42); g.stroke(); }
    g.fillStyle = "#3a3833"; g.beginPath(); g.arc(-126, 0, 5, 0, 7); g.fill();
    g.restore();
  }
  g.save(); g.globalAlpha = 0.9; g.drawImage(hall, cx - iw / 2, cy - ih / 2, iw, ih); g.restore();
  // seen from this far, cabinets and cables read as the lines of a circuit
  if (shrink > 0.6) {
    const k = (shrink - 0.6) / 0.4; g.save(); g.beginPath(); g.rect(cx - iw / 2, cy - ih / 2, iw, ih); g.clip(); g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 22; i++) { const y = cy - ih / 2 + ((i + 0.5) / 22) * ih; g.strokeStyle = `rgba(${i % 3 ? "120,220,255" : "255,190,110"},${0.35 * k})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx - iw / 2, y); g.lineTo(cx - iw * 0.2 + ((i * 37) % 40), y); g.lineTo(cx - iw * 0.14 + ((i * 37) % 40), y + 3); g.lineTo(cx + iw / 2, y + 3); g.stroke(); }
    const sweep = cx - iw / 2 + ((tt * 0.5) % 1.4) * iw; const sg = g.createLinearGradient(sweep - 20, 0, sweep + 20, 0); sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, `rgba(220,245,255,${0.55 * k})`); sg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = sg; g.fillRect(cx - iw / 2, cy - ih / 2, iw, ih); g.restore();
  }
  const flash = Math.max(0, 1 - Math.abs(tt - 3.45) / 0.35); if (flash > 0) { g.fillStyle = `rgba(225,247,255,${flash * 0.6})`; g.fillRect(0, 0, w, h); }
}

/** The sentence reads itself: first word by word, then every word looks at every other one at once. */
function drawAttention(g: CanvasRenderingContext2D, w: number, h: number, tt: number, words: string[]) {
  g.fillStyle = "#03060c"; g.fillRect(0, 0, w, h);
  const n = words.length, gap = Math.min(150, (w * 0.86) / n), top = h * 0.1, low = h * 0.31, X = (i: number) => w / 2 + (i - (n - 1) / 2) * gap, all = Math.max(0, Math.min(1, (tt - 3) / 0.9)), step = Math.min(n - 1, tt / 0.42);
  const halo = g.createRadialGradient(w / 2, (top + low) / 2, 0, w / 2, (top + low) / 2, h * 0.75); halo.addColorStop(0, `rgba(70,140,255,${0.08 + all * 0.24})`); halo.addColorStop(1, "rgba(30,70,200,0)"); g.fillStyle = halo; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const own = 0.5 + 0.5 * Math.sin(i * 2.7 + j * 4.1 + tt * 0.9), a = all > 0 ? all * (0.10 + 0.62 * own * own) : j === i + 1 && step >= j ? 0.7 * Math.max(0, 1 - (step - j) * 0.45) : 0;
    if (a <= 0.01) continue;
    const hue = 205 + ((i * 23 + j * 11) % 5) * 14, l = g.createLinearGradient(X(i), top, X(j), low); l.addColorStop(0, `hsla(${hue},100%,72%,${a})`); l.addColorStop(1, `hsla(${hue + 24},100%,66%,${a * 0.6})`);
    g.strokeStyle = l; g.lineWidth = 0.8 + own * 2.2 * all; g.beginPath(); g.moveTo(X(i), top + 13); g.bezierCurveTo(X(i), (top + low) / 2, X(j), (top + low) / 2, X(j), low - 13); g.stroke();
  }
  g.globalCompositeOperation = "source-over";
  g.font = `600 ${Math.round(Math.min(20, gap * 0.16 + 6))}px 'Chakra Petch', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  for (let i = 0; i < n; i++) for (const y of [top, low]) { const lit = all > 0 ? 1 : step >= i ? 1 - Math.min(0.72, (step - i) * 0.3) : 0.12, tw = g.measureText(words[i]).width + 18; g.fillStyle = `rgba(10,22,42,${0.6 + 0.35 * lit})`; g.strokeStyle = `rgba(140,200,255,${0.2 + 0.7 * lit})`; g.lineWidth = 1.2; g.beginPath(); g.roundRect(X(i) - tw / 2, y - 14, tw, 28, 5); g.fill(); g.stroke(); g.fillStyle = `rgba(236,246,255,${0.15 + 0.85 * lit})`; g.fillText(words[i], X(i), y + 1); }
  const flash = Math.max(0, 1 - Math.abs(tt - 3.1) / 0.4); if (flash > 0) { g.fillStyle = `rgba(200,228,255,${flash * 0.4})`; g.fillRect(0, 0, w, h); }
  const v = g.createLinearGradient(0, h * 0.36, 0, h); v.addColorStop(0, "rgba(3,6,12,0)"); v.addColorStop(0.25, "rgba(3,6,12,0.7)"); v.addColorStop(1, "rgba(3,6,12,0.97)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
}

interface Node { x: number; y: number; at: number; own: boolean; links: number[]; p: number }
/** The player's own machines in the middle, and everyone else's around them. */
function weave(layout?: Layout): Node[] {
  const own = Object.values(layout?.modules ?? {}).slice(0, 26).map((m): Node => ({ x: (m.x - 11) / 34, y: (m.y - 7) / 34, at: 0, own: true, links: [], p: m.x + m.y }));
  const rnd = noise(1990), all = own;
  for (let i = 0; i < 260; i++) { const a = rnd() * TAU, r = 0.3 + Math.sqrt(rnd()) * 1.5; all.push({ x: Math.cos(a) * r * 1.5, y: Math.sin(a) * r * 0.86, at: 1.6 + r * 1.9 + rnd() * 0.5, own: false, links: [], p: rnd() * 9 }); }
  all.forEach((n, i) => { n.links = all.map((m, j): [number, number] => [Math.hypot(m.x - n.x, m.y - n.y), j]).filter(([d, j]) => j < i && d > 0.001).sort((a, b) => a[0] - b[0]).slice(0, n.own ? 1 : 2).map(([, j]) => j); });
  return all;
}

/** One link, then ten, then too many to count. */
function drawWeb(g: CanvasRenderingContext2D, w: number, h: number, tt: number, nodes: Node[]) {
  g.fillStyle = "#020503"; g.fillRect(0, 0, w, h);
  const zoom = h * (0.95 - 0.5 * Math.min(1, tt / 7) ** 0.7), cx = w / 2, cy = h * 0.3, turn = tt * 0.012, cs = Math.cos(turn), sn = Math.sin(turn);
  const at = (n: Node): [number, number] => [cx + (n.x * cs - n.y * sn) * zoom, cy + (n.x * sn + n.y * cs) * zoom];
  const halo = g.createRadialGradient(cx, cy, 0, cx, cy, h * 0.7); halo.addColorStop(0, "rgba(90,255,150,0.13)"); halo.addColorStop(1, "rgba(40,160,120,0)"); g.fillStyle = halo; g.fillRect(0, 0, w, h);
  g.lineWidth = 1;
  nodes.forEach((n) => { const age = tt - n.at; if (age < 0) return; const [x, y] = at(n); for (const j of n.links) { const m = nodes[j]; if (tt < m.at) continue; const [a, b] = at(m), k = Math.min(1, age / 0.6); g.strokeStyle = n.own ? "rgba(125,255,154,0.55)" : `rgba(120,230,200,${0.16 + 0.2 * Math.max(0, 1 - age)})`; g.beginPath(); g.moveTo(a, b); g.lineTo(a + (x - a) * k, b + (y - b) * k); g.stroke(); const q = (tt * 0.35 + n.p) % 1; if (k === 1 && q < 0.5) { g.fillStyle = "rgba(220,255,232,0.9)"; g.fillRect(a + (x - a) * q * 2 - 1, b + (y - b) * q * 2 - 1, 2, 2); } } });
  nodes.forEach((n) => { const age = tt - n.at; if (age < 0) return; const [x, y] = at(n), pop = Math.max(0, 1 - age / 0.5), r = (n.own ? 3.2 : 1.9) + pop * 5; g.fillStyle = n.own ? "#b9ffc8" : "#8fe6cc"; g.shadowColor = "#7dff9a"; g.shadowBlur = n.own ? 12 : 5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); });
  g.shadowBlur = 0;
  const v = g.createLinearGradient(0, h * 0.3, 0, h); v.addColorStop(0, "rgba(2,5,3,0)"); v.addColorStop(0.3, "rgba(2,5,3,0.62)"); v.addColorStop(1, "rgba(2,5,3,0.96)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
}

/** A golden chandelier comes down out of the dark: plates, coils of coaxial line, and at the very bottom one small chip. */
function drawFridge(g: CanvasRenderingContext2D, w: number, h: number, tt: number) {
  g.fillStyle = "#020405"; g.fillRect(0, 0, w, h);
  const ease = 1 - Math.pow(1 - Math.min(1, tt / 4.2), 3), s = h / 900, cx = w / 2, top = (-430 + ease * 400) * s, glow = Math.min(1, Math.max(0, (tt - 3.4) / 1.6));
  const halo = g.createRadialGradient(cx, h * 0.3, 0, cx, h * 0.3, h * 0.75); halo.addColorStop(0, `rgba(255,206,130,${0.1 + 0.1 * ease})`); halo.addColorStop(0.5, "rgba(120,90,220,0.07)"); halo.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = halo; g.fillRect(0, 0, w, h);
  const gold = (x0: number, x1: number) => { const f = g.createLinearGradient(x0, 0, x1, 0), at = 0.5 + 0.34 * Math.sin(tt * 0.32); f.addColorStop(0, "#3a240a"); f.addColorStop(Math.max(0.05, at - 0.26), "#b9822e"); f.addColorStop(at, "#fff1c4"); f.addColorStop(Math.min(0.95, at + 0.2), "#c9923a"); f.addColorStop(1, "#2c1a06"); return f; };
  const plates: [number, number][] = [[0, 250], [96, 226], [186, 196], [262, 164], [326, 130]];
  g.lineCap = "round";
  plates.forEach(([y, r], i) => {
    const Y = top + y * s, R = r * s, nx = plates[i + 1];
    if (nx) {
      const Y2 = top + nx[0] * s, R2 = nx[1] * s;
      for (const k of [-0.82, -0.5, 0.5, 0.82]) { g.fillStyle = gold(cx + k * R2 - 5 * s, cx + k * R2 + 5 * s); g.fillRect(cx + k * R2 - 3 * s, Y, 6 * s, Y2 - Y); }
      // the lines loop once, so that the cold may shrink them
      for (let k = -9; k <= 9; k++) { const x = cx + k * R2 * 0.076, mid = (Y + Y2) / 2, b = (k % 2 ? 7 : -7) * s; g.strokeStyle = k % 3 ? "rgba(226,170,92,0.9)" : "rgba(238,232,220,0.85)"; g.lineWidth = 1.5 * s; g.beginPath(); g.moveTo(x, Y); g.bezierCurveTo(x, mid - 16 * s, x + b * 2, mid - 12 * s, x + b, mid); g.bezierCurveTo(x - b, mid + 12 * s, x, mid + 14 * s, x, Y2); g.stroke(); if (tt > 3.4) { const q = (tt * 0.55 + k * 0.13 + i * 0.2) % 1; g.fillStyle = `rgba(200,225,255,${glow * Math.sin(q * Math.PI)})`; g.beginPath(); g.arc(x, Y + (Y2 - Y) * q, 2 * s, 0, Math.PI * 2); g.fill(); } }
    }
    g.fillStyle = "rgba(0,0,0,0.55)"; g.beginPath(); g.ellipse(cx, Y + 13 * s, R, R * 0.13, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = gold(cx - R, cx + R); g.beginPath(); g.ellipse(cx, Y + 9 * s, R, R * 0.13, 0, 0, Math.PI); g.lineTo(cx - R, Y); g.ellipse(cx, Y, R, R * 0.13, 0, Math.PI, 0, true); g.fill();
    g.fillStyle = "rgba(255,226,160,0.22)"; g.beginPath(); g.ellipse(cx, Y, R, R * 0.13, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = "rgba(255,240,205,0.7)"; g.lineWidth = 1 * s; g.stroke();
  });
  const Y = top + 352 * s; g.fillStyle = gold(cx - 34 * s, cx + 34 * s); g.fillRect(cx - 30 * s, Y - 18 * s, 60 * s, 34 * s); g.fillStyle = "#0b0d16"; g.fillRect(cx - 17 * s, Y - 12 * s, 34 * s, 22 * s);
  if (glow > 0) { const f = g.createRadialGradient(cx, Y, 0, cx, Y, 150 * s); f.addColorStop(0, `rgba(190,170,255,${0.75 * glow})`); f.addColorStop(0.2, `rgba(130,110,255,${0.32 * glow})`); f.addColorStop(1, "rgba(90,70,220,0)"); g.fillStyle = f; g.fillRect(cx - 150 * s, Y - 150 * s, 300 * s, 300 * s); for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(236,230,255,${glow * (0.55 + 0.45 * Math.sin(tt * 2.1 + k * 1.7))})`; g.fillRect(cx + (-13 + (k % 3) * 10) * s, Y + (-8 + Math.floor(k / 3) * 10) * s, 6 * s, 4 * s); } }
  // cold air falls
  for (let k = 0; k < 40; k++) { const q = (tt * 0.12 + ((k * 0.618) % 1)) % 1, x = cx + (((k * 0.754) % 1) - 0.5) * 420 * s, y = top + (330 + q * 260) * s; g.fillStyle = `rgba(190,215,255,${0.10 * ease * Math.sin(q * Math.PI)})`; g.beginPath(); g.ellipse(x, y, 44 * s, 9 * s, 0, 0, Math.PI * 2); g.fill(); }
  const v = g.createLinearGradient(0, h * 0.34, 0, h); v.addColorStop(0, "rgba(2,4,5,0)"); v.addColorStop(0.16, "rgba(2,4,5,0.7)"); v.addColorStop(1, "rgba(2,4,5,0.97)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
}

/** A lattice that makes mistakes everywhere and heals them, and a light that grows steadier the larger the lattice gets. */
function drawTolerant(g: CanvasRenderingContext2D, w: number, h: number, tt: number) {
  g.fillStyle = "#04030a"; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.205, sizes = [3, 5, 7, 11], stage = Math.min(3, Math.floor(tt / 2)), n = sizes[stage], born = Math.min(1, (tt - stage * 2) / 0.7), span = h * (0.17 + stage * 0.045), cell = span / n, shake = (1 / n) * (0.5 + 0.5 * Math.sin(tt * 23) * Math.sin(tt * 7.3) * Math.sin(tt * 3.1 + 1));
  const rnd = (k: number) => { const s = Math.sin(k * 127.1) * 43758.5453; return s - Math.floor(s); }, power = Math.min(1, tt / 1.2) * (0.62 + stage * 0.13) * (1 - shake * 2.2);
  const halo = g.createRadialGradient(cx, cy, 0, cx, cy, h * (0.3 + stage * 0.06)); halo.addColorStop(0, `rgba(236,226,255,${0.62 * power})`); halo.addColorStop(0.25, `rgba(164,124,255,${0.34 * power})`); halo.addColorStop(1, "rgba(90,50,220,0)"); g.fillStyle = halo; g.fillRect(0, 0, w, h);
  const at = (x: number, y: number): [number, number] => [cx + (x - (n - 1) / 2) * cell, cy + (y - (n - 1) / 2) * cell], old = stage ? sizes[stage - 1] : 0, edge = (x: number, y: number) => Math.max(Math.abs(x - (n - 1) / 2), Math.abs(y - (n - 1) / 2)) > old / 2, scale = (x: number, y: number) => (edge(x, y) ? born * born * (3 - 2 * born) : 1);
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const k = scale(x, y), [X, Y] = at(x, y);
    if (x < n - 1 && y < n - 1) { const [X2, Y2] = at(x + 0.5, y + 0.5), s = cell * 0.5 * Math.min(k, scale(x + 1, y + 1)); g.fillStyle = (x + y) % 2 ? "rgba(255,206,122,0.13)" : "rgba(150,120,255,0.18)"; g.beginPath(); g.moveTo(X2 - s, Y2); g.lineTo(X2, Y2 - s); g.lineTo(X2 + s, Y2); g.lineTo(X2, Y2 + s); g.fill(); }
    g.fillStyle = "#e9e0ff"; g.shadowColor = "#a47cff"; g.shadowBlur = 8; g.beginPath(); g.arc(X, Y, Math.max(1.6, cell * 0.12) * k, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
  }
  // every error is seen by two neighbours, and joined up before it can spread
  const many = Math.round(n * 0.9);
  for (let k = 0; k < many; k++) { const beat = tt * 1.1 + k * 0.37, age = beat % 1, id = Math.floor(beat) * 17 + k * 5, x = Math.floor(rnd(id) * n), y = Math.floor(rnd(id + 3) * n), flat = rnd(id + 7) > 0.5, x2 = Math.min(n - 1, x + (flat ? 1 : 0)), y2 = Math.min(n - 1, y + (flat ? 0 : 1)), [X, Y] = at(x, y), [X2, Y2] = at(x2, y2), heal = Math.max(0, (age - 0.4) / 0.6), r = cell * 0.26;
    g.fillStyle = `rgba(255,110,170,${0.9 * (1 - heal)})`; g.beginPath(); g.arc(X, Y, r * (1 + age * 0.4), 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(X2, Y2, r * (1 + age * 0.4), 0, Math.PI * 2); g.fill();
    if (heal > 0) { g.strokeStyle = `rgba(255,224,140,${Math.sin(heal * Math.PI)})`; g.lineWidth = Math.max(2, cell * 0.1); g.lineCap = "round"; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + (X2 - X) * Math.min(1, heal * 2), Y + (Y2 - Y) * Math.min(1, heal * 2)); g.stroke(); } }
  const v = g.createLinearGradient(0, h * 0.3, 0, h); v.addColorStop(0, "rgba(4,3,10,0)"); v.addColorStop(0.24, "rgba(4,3,10,0.72)"); v.addColorStop(1, "rgba(4,3,10,0.97)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
}

const TINTS: Record<string, string> = { tube: "#ffb45a", mainframe: "#9fdcff", personal: "#7dff9a", datacentre: "#5fb0ff", training: "#3fe0c8", quantum: "#b79bff" };

/** The last page: the six halls exactly as the player left them. */
export function Finale() {
  const c = useClient(), s = c.state, lang = getLang(), row = useRef<HTMLDivElement>(null);
  const list = ERAS.map((era) => ({ era, ex: [...s.museum].reverse().find((m) => m.era === era.id) }));
  useEffect(() => { row.current?.querySelectorAll("canvas").forEach((cv, i) => { const ex = list[i].ex; if (ex) drawExhibit(cv.getContext("2d")!, ex.layout, ex.era, cv.width, cv.height); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const leave = (museum: boolean) => { c.ui.finaleOpen = false; if (museum) c.ui.workspace = "museum"; c.notify(); };
  return (
    <div className="finale">
      <div className="kick">{t("fin.kicker")}</div>
      <h1>{t("fin.title")}</h1>
      <p>{t("fin.line")}</p>
      <div className="fin-row" ref={row}>
        {list.map(({ era, ex }, i) => (
          <div key={era.id} className={"fin-card" + (ex ? "" : " none")} style={{ ["--k" as string]: TINTS[era.id], ["--i" as string]: i }}>
            <canvas width={480} height={320} />
            <div className="yr">{era.years[0]}</div>
            <div className="nm">{t("fin." + era.id)}{ex ? "" : `, ${t("fin.missing")}`}</div>
            {ex && <dl><dt>{t("fin.peak")}</dt><dd>{fmtFlops(ex.useful, 1, era.unit ?? "FLOPS")}</dd><dt>{t("fin.power")}</dt><dd>{fmtW(ex.peakPowerW)}</dd><dt>{t("fin.done")}</dt><dd>{ex.tasksCompleted}</dd><dt>{t("museum.earned")}</dt><dd>{ex.totalEarned >= 1e6 ? fmtCompactCash(ex.totalEarned) : fmtCash(ex.totalEarned, lang)}</dd><dt>{t("fin.time")}</dt><dd>{fmtDuration(ex.sessionSec)}</dd></dl>}
          </div>
        ))}
      </div>
      <div className="thanks">{t("fin.thanks")}</div>
      <div className="acts"><button className="btn cyan" onClick={() => leave(true)}>{t("rev.cta")}</button><button className="btn ghost" onClick={() => leave(false)}>{t("fin.stay")}</button></div>
    </div>
  );
}

export function Reveal() {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const parts = useRef<{ x: number; y: number; vx: number; vy: number; hue: number }[]>([]);
  const chip = useRef<HTMLCanvasElement | null>(null), web = useRef<Node[] | null>(null);
  const ref = useCanvasLoop((g, w, h, tt) => {
    if (s.campaign.era === "mainframe") { chip.current ??= exhibit(s.museum[s.museum.length - 1]?.layout); drawChip(g, w, h, tt, chip.current); return; }
    if (s.campaign.era === "datacentre") { drawAttention(g, w, h, tt, t("rev.line1").replace(".", "").split(" ")); return; }
    if (s.campaign.era === "quantum") { drawTolerant(g, w, h, tt); return; }
    if (s.campaign.era === "training") { drawFridge(g, w, h, tt); return; }
    if (s.campaign.era === "personal") { web.current ??= weave(s.museum[s.museum.length - 1]?.layout); drawWeb(g, w, h, tt, web.current); return; }
    if (!parts.current.length) for (let i = 0; i < 380; i++) parts.current.push({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, hue: Math.random() });
    g.fillStyle = "rgba(0,0,0,0.18)";
    g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.2;
    const phase = Math.min(1, tt / 3.2); // gather
    const shift = Math.min(1, Math.max(0, (tt - 2.6) / 1.6)); // amber -> cyan
    for (const p of parts.current) {
      const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) + 1;
      if (tt < 3.2) { p.vx += (dx / d) * 0.25 * phase; p.vy += (dy / d) * 0.25 * phase; }
      else { p.vx += (-dy / d) * 0.12 + (dx / d) * 0.02; p.vy += (dx / d) * 0.12 + (dy / d) * 0.02; }
      p.vx *= 0.96; p.vy *= 0.96;
      p.x += p.vx; p.y += p.vy;
      const r = Math.round(255 * (1 - shift) + 79 * shift), gg = Math.round(150 * (1 - shift) + 216 * shift), b = Math.round(40 * (1 - shift) + 255 * shift);
      g.fillStyle = `rgba(${r},${gg},${b},${0.55 + 0.4 * p.hue})`;
      g.fillRect(p.x, p.y, 1.6, 1.6);
    }
    if (tt > 2.4) {
      const k = Math.min(1, (tt - 2.4) / 1.2);
      // flash + rings
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, 160 * k);
      grd.addColorStop(0, `rgba(220,250,255,${0.5 * k})`); grd.addColorStop(1, "rgba(79,216,255,0)");
      g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, 160 * k, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 4; i++) {
        const rr = ((tt * 60 + i * 70) % 280);
        g.strokeStyle = `rgba(79,216,255,${0.35 * (1 - rr / 280)})`; g.lineWidth = 1.5;
        g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke();
      }
      // point-contact transistor wireframe
      g.save(); g.translate(cx, cy); g.globalAlpha = k;
      g.strokeStyle = "#e8fbff"; g.lineWidth = 1.6; g.shadowColor = "#4fd8ff"; g.shadowBlur = 14;
      g.strokeRect(-46, 18, 92, 22); // germanium base
      g.beginPath(); g.moveTo(-34, -48); g.lineTo(0, 16); g.lineTo(34, -48); g.closePath(); g.stroke(); // plastic wedge
      g.beginPath(); g.moveTo(-3, 16); g.lineTo(-3, 18); g.moveTo(3, 16); g.lineTo(3, 18); g.stroke();
      g.beginPath(); g.moveTo(-20, -20); g.lineTo(-60, -44); g.moveTo(20, -20); g.lineTo(60, -44); g.moveTo(0, 40); g.lineTo(0, 64); g.stroke();
      g.restore();
    }
  });
  const close = (museum: boolean) => { c.ui.revealOpen = false; if (museum) c.ui.workspace = "museum"; c.notify(); };
  const ex = s.museum[s.museum.length - 1], next = nextEra(s.campaign.era);
  return (
    <div className={"reveal" + (t("rev.title").length > 12 ? " long" : "")}>
      <canvas ref={ref} />
      <div className="content" style={{ marginTop: "26vh" }}>
        <div className="kick">{t("rev.kicker")}</div>
        <div className="date">{t("rev.date")}</div>
        <h1>{t("rev.title")}</h1>
        <p className="l1">{t("rev.line1")}</p>
        <p className="l2">{t("rev.line2")}</p>
        <p className="l3">{t("rev.line3")}</p>
        {ex && (
          <div className="stats">
            <div>{t("museum.peak")}<b>{fmtFlops(ex.useful)}</b></div>
            <div>{t("museum.earned")}<b>{fmtCash(ex.totalEarned, lang)}</b></div>
            <div>{t("museum.tasks")}<b>{ex.tasksCompleted}</b></div>
            <div>{t("museum.session")}<b>{fmtDuration(ex.sessionSec)}</b></div>
          </div>
        )}
        <div className="acts">
          {next && <button className="btn cyan" onClick={() => c.nextEra()}>{t("rev.next")}</button>}
          {next ? <button className="btn" onClick={() => close(true)}>{t("rev.cta")}</button> : <button className="btn cyan" onClick={() => { c.ui.revealOpen = false; c.ui.finaleOpen = true; c.notify(); }}>{t("fin.show")}</button>}
          <button className="btn ghost" onClick={() => close(false)}>{t("rev.continue")}</button>
        </div>
      </div>
    </div>
  );
}

export function TitleScreen({ client, onStart }: { client: GameClient; onStart: () => void }) {
  const [name, setName] = useState(client.state.companyName);
  const [lang, setLangState] = useState(client.settings.lang);
  const hasSave = client.hasAnySave();
  const tubes = useMemo(bakeTube, []);
  const ref = useCanvasLoop((g, w, h, tt) => {
    g.fillStyle = "#050403"; g.fillRect(0, 0, w, h);
    // racks of tubes receding into the dark; a warm-up wave sweeps across them
    const rows = 5, wave = (tt * 0.22) % 1.6;
    for (let r = 0; r < rows; r++) {
      const depth = (r + 1) / rows, size = 34 + depth * depth * 118, gap = size * 0.98;
      const base = h * 0.6 + Math.pow(depth, 1.7) * h * 0.44, off = r % 2 ? gap / 2 : 0;
      for (let x = -gap + off, i = 0; x < w + gap; x += gap, i++) {
        const near = Math.exp(-Math.pow((x / w - wave + 0.3) * 4.5, 2));
        const heat = Math.min(1, tt * 0.5 - (rows - r) * 0.12) * (0.66 + 0.16 * Math.sin(tt * (1.4 + (i % 4) * 0.4) + i * 2.1 + r) + near * 0.5);
        const s = (size * 2.2) / 220, dw = 160 * s, dh = 220 * s, y = base - dh * 0.74;
        g.globalAlpha = 0.3 + depth * 0.7; g.drawImage(tubes.dark, x - dw / 2, y, dw, dh);
        if (heat > 0.02) { g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.min(1, heat) * (0.45 + depth * 0.55); g.drawImage(tubes.lit, x - dw / 2, y, dw, dh); if (near > 0.15) { g.globalAlpha = near * 0.8; g.drawImage(tubes.lit, x - dw / 2, y, dw, dh); } g.globalCompositeOperation = "source-over"; }
      }
      g.globalAlpha = 1;
      const haze = g.createLinearGradient(0, base - size, 0, base + size); haze.addColorStop(0, "rgba(5,4,3,0)"); haze.addColorStop(1, `rgba(5,4,3,${0.5 * (1 - depth)})`); g.fillStyle = haze; g.fillRect(0, base - size, w, size * 2);
    }
    // oscilloscope trace
    g.strokeStyle = "rgba(255,176,0,0.55)"; g.lineWidth = 1.5; g.shadowColor = "#ffb000"; g.shadowBlur = 10;
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const yy = h * 0.2 + Math.sin(x * 0.012 + tt * 2) * 14 * Math.sin(tt * 0.5) + Math.sin(x * 0.05 + tt * 7) * 3;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke(); g.shadowBlur = 0;
    // vignette
    const v = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.9);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.8)");
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  });
  const start = (fresh: boolean) => {
    audio.init();
    audio.setVolumes(client.settings.volumes);
    audio.startMusic();
    audio.play("apply");
    if (fresh) {
      client.newGame();
      client.state.companyName = name.trim().slice(0, 40) || client.state.companyName;
      onStart();
    } else {
      void client.continueLatest().then(() => { client.paused = false; onStart(); });
    }
  };
  void lang;
  return (
    <div className="title">
      <canvas ref={ref} />
      <div className="langs">
        <div className="seg">{(["ro", "en"] as const).map((l) => <button key={l} className={client.settings.lang === l ? "on" : ""} onClick={() => { client.updateSettings({ lang: l }); setLangState(l); }}>{l.toUpperCase()}</button>)}</div>
      </div>
      <div className="box">
        <h1>OVERCLOCK</h1>
        <div className="tag">{t("app.subtitle")}</div>
        <div className="company">
          <label>{t("title.company")}</label>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        </div>
        <div className="menu">
          <button className="btn primary" onClick={() => start(true)}>{t("settings.new_game")}</button>
          {hasSave && <button className="btn" onClick={() => start(false)}>{t("common.continue")}</button>}
        </div>
      </div>
      <div className="foot">{t("title.foot")}</div>
    </div>
  );
}
