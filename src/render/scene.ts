import type { GameClient } from "../app/client";
import { brass, lin, noise, rad, TAU, TILE, type G } from "./paint";
import { bakeGlow } from "./office";
import { bakeRoom, bakeShaft, EDGE, ROOM_SCALE, WALL, WINDOWS } from "./room";

// Shared ground for the prologue's two scenes. They play in the same hall, on the same spot of the screen, as the game.

export const HALL_W = 24 * TILE, HALL_H = 16 * TILE;
export interface Point { x: number; y: number }

let room: HTMLCanvasElement, shaft: HTMLCanvasElement;
const glows = new Map<string, HTMLCanvasElement>();
export function glow(g: G, x: number, y: number, size: number, rgb: [number, number, number], alpha: number) {
  if (alpha <= 0.004) return;
  const key = rgb.join();
  if (!glows.has(key)) glows.set(key, bakeGlow(...rgb));
  g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.min(1, alpha);
  g.drawImage(glows.get(key)!, x - size / 2, y - size / 2, size, size);
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
}
export const WARM: [number, number, number] = [255, 176, 84], AMBER: [number, number, number] = [255, 160, 50], CYAN: [number, number, number] = [110, 220, 255];

const motes = (() => { const n = noise(46); return Array.from({ length: 60 }, () => ({ w: Math.floor(n() * WINDOWS.length), x: n() * 150, y: n() * 300, s: 0.4 + n() * 0.9, p: n() * 9 })); })();

/** The hall at a time of day: 1 is morning sun through the windows, 0 is night. */
export function drawHall(g: G, time: number, day: number, reduced: boolean) {
  room ??= bakeRoom(24, 16, TILE); shaft ??= bakeShaft();
  g.drawImage(room, -EDGE, -WALL, room.width / ROOM_SCALE, room.height / ROOM_SCALE);
  for (const x of WINDOWS) { g.fillStyle = lin(g, 0, -WALL + 7, 0, -WALL + 34, [0, `rgba(190,215,235,${day * 0.75})`], [1, `rgba(255,232,180,${day * 0.85})`]); for (let k = 0; k < 4; k++) for (const r of [0, 1]) g.fillRect(x * TILE + 1 + k * 18.7, -WALL + 8 + r * 13.4, 17, 12); }
  g.fillStyle = `rgba(2,4,10,${0.46 - day * 0.38})`; g.fillRect(-EDGE, -WALL, HALL_W + EDGE * 2, HALL_H + WALL + EDGE);
  g.globalCompositeOperation = "lighter";
  WINDOWS.forEach((x, i) => { g.globalAlpha = 0.05 + day * 0.36 + (reduced ? 0 : Math.sin(time * 0.3 + i) * 0.015); g.drawImage(shaft, x * TILE - 8 + (day - 0.5) * 26, -WALL + 34, 210, 330); });
  if (!reduced) for (const m of motes) { const y = (m.y + time * 5 * m.s) % 300, k = Math.sin((y / 300) * Math.PI); g.globalAlpha = k * day * 0.5; g.fillStyle = "#ffe0a8"; g.beginPath(); g.arc(WINDOWS[m.w] * TILE + 14 + y * 0.28 + m.x * 0.6 + Math.sin(time * 0.6 + m.p) * 6, y - 14, m.s, 0, TAU); g.fill(); }
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
}

/** The small plate the game uses for cluster tags. */
export function plate(g: G, cx: number, y: number, text: string, color: string, sub = ""): number {
  g.font = "700 12px 'Chakra Petch', sans-serif";
  const a = g.measureText(text).width; g.font = "500 11px 'IBM Plex Mono', monospace";
  const b = sub ? g.measureText(sub).width + 9 : 0, w = a + b + 20, x = cx - w / 2;
  g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.roundRect(x + 1, y + 2, w, 20, 4); g.fill();
  g.fillStyle = "rgba(23,17,10,0.95)"; g.beginPath(); g.roundRect(x, y, w, 20, 4); g.fill(); g.strokeStyle = color; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = color; g.fillRect(x + 1.5, y + 3, 3, 14);
  g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = "#f6e8c8"; g.font = "700 12px 'Chakra Petch', sans-serif"; g.fillText(text, x + 11, y + 10.5);
  if (sub) { g.fillStyle = color; g.font = "500 11px 'IBM Plex Mono', monospace"; g.fillText(sub, x + 20 + a, y + 10.5); }
  return w;
}

/** A name with one line about its owner underneath. */
export function nameplate(g: G, cx: number, y: number, name: string, line: string, color: string) {
  g.font = "500 10.5px 'IBM Plex Mono', monospace";
  const w = Math.max(64, g.measureText(line).width + 16), x = cx - w / 2;
  g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.roundRect(x + 1, y + 2, w, 34, 4); g.fill();
  g.fillStyle = "rgba(23,17,10,0.95)"; g.beginPath(); g.roundRect(x, y, w, 34, 4); g.fill(); g.strokeStyle = color; g.lineWidth = 1.2; g.stroke();
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(line, cx, y + 24.5);
  g.fillStyle = "#f6e8c8"; g.font = "700 12.5px 'Chakra Petch', sans-serif"; g.fillText(name, cx, y + 11);
}

/** Corner brackets, as around a selected machine. */
export function brackets(g: G, x: number, y: number, w: number, h: number, color: string, alpha: number) {
  const L = 11;
  g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 2; g.lineCap = "butt"; g.beginPath();
  g.moveTo(x, y + L); g.lineTo(x, y); g.lineTo(x + L, y); g.moveTo(x + w - L, y); g.lineTo(x + w, y); g.lineTo(x + w, y + L);
  g.moveTo(x + w, y + h - L); g.lineTo(x + w, y + h); g.lineTo(x + w - L, y + h); g.moveTo(x + L, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h - L);
  g.stroke(); g.globalAlpha = 1;
}

/** The amber marker of the tutorial, for things that live on a canvas. */
export function marker(g: G, x: number, y: number, w: number, h: number, time: number) {
  const k = 0.5 + 0.5 * Math.sin(time * 5);
  g.save(); g.shadowColor = "#ffb000"; g.shadowBlur = 14 + k * 12; g.strokeStyle = `rgba(255,190,40,${0.75 + 0.25 * k})`; g.lineWidth = 2.4; g.beginPath(); g.roundRect(x, y, w, h, 8); g.stroke(); g.restore();
  const ay = y - 14 - Math.abs(Math.sin(time * 4)) * 5;
  g.fillStyle = "#ffb000"; g.beginPath(); g.moveTo(x + w / 2, ay + 9); g.lineTo(x + w / 2 - 8, ay); g.lineTo(x + w / 2 + 8, ay); g.fill();
}

interface Popup { text: string; x: number; y: number; born: number; color: string; size: number }

export abstract class Scene {
  protected time = 0;
  protected pointer: Point | null = null;
  private popups: Popup[] = [];
  private hook = (e: { kind: string; params?: Record<string, string | number> }) => this.onEvent(e.kind, e.params ?? {});
  constructor(protected client: GameClient) { client.eventHooks.add(this.hook); }
  destroy() { this.client.eventHooks.delete(this.hook); }
  protected get p() { return this.client.state.prologue; }
  protected get reduced() { return this.client.settings.reducedEffects; }

  /** Draws one frame in hall coordinates. */
  protected abstract paint(g: G, dt: number): void;
  protected onEvent(_kind: string, _p: Record<string, string | number>) {}
  down(_at: Point) {}
  move(at: Point | null) { this.pointer = at; }
  up(_at: Point) {}
  /** CSS cursor for whatever is under the pointer. */
  cursor(): string { return "default"; }

  frame(g: G, w: number, h: number, dt: number) {
    this.time += dt;
    const f = fit(w, h);
    g.fillStyle = "#0b0a08"; g.fillRect(0, 0, w, h);
    g.save(); g.translate(f.x, f.y); g.scale(f.z, f.z);
    this.paint(g, dt);
    this.popups = this.popups.filter((p) => this.time - p.born < 2.1);
    for (const p of this.popups) {
      const k = (this.time - p.born) / 2.1, s = Math.min(1, k * 9) * 0.65 + 0.5 - Math.min(0.15, Math.max(0, k - 0.11) * 1.2);
      g.save(); g.translate(p.x, p.y - 44 * (1 - (1 - k) ** 2)); g.scale(s, s); g.globalAlpha = k > 0.65 ? (1 - k) / 0.35 : 1;
      g.font = `700 ${p.size}px 'Chakra Petch', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.strokeStyle = "#0a0604"; g.lineWidth = 5; g.strokeText(p.text, 0, 0); g.fillStyle = p.color; g.fillText(p.text, 0, 0); g.restore();
    }
    g.restore();
  }
  protected popup(x: number, y: number, text: string, color: string, size = 18) { this.popups.push({ x, y, text, color, size, born: this.time }); }
}

/** The same fit as GridView: the whole hall, centred. */
export function fit(w: number, h: number) {
  const z = Math.min(w / (HALL_W + EDGE * 2), h / (HALL_H + WALL + EDGE));
  return { z, x: (w - (HALL_W + EDGE * 2) * z) / 2 + EDGE * z, y: (h - (HALL_H + WALL + EDGE) * z) / 2 + WALL * z };
}

export const ease = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
export { brass, lin, rad, TAU };
export type { G };
