import { audio } from "../audio/audio";
import type { GameClient } from "../app/client";
import { t } from "../i18n";
import { angle, bestTurns, DRUM, drumMap, inCore, legs, moveCard, readyAt, rings, ROUTINE_MAP, turnsFor } from "../sim/programs";
import type { RoutineId, StepKind } from "../sim/types";
import { canvas, lin, noise, rad, rr, TAU, type G } from "./paint";

// The magnetic drum, seen from its end. Cards sit around the rim; the reading arm goes round and never stops. Its way
// through the chosen program winds inwards: solid while the machine works, dashed red while it waits for a card. A
// program that waits a lot is a long red spiral, a good one is a single loop.

export const ROUTINE_COLOR: Record<RoutineId, string> = { sum: "#ffc24d", match: "#7fe39a", sort: "#5fd4ff", table: "#bd97ff", curve: "#ff8f70", grid: "#ff9fd6" };
const WAIT = "#ff5548", READY = "#6dff9c";
/** A tune out of a program: every kind of card has its note, so a drum that rarely waits has a rhythm. */
const NOTE: Record<StepKind, number> = { read: 62, find: 69, add: 74, multiply: 57, compare: 66, keep: 71, print: 50 };

// ---------- drawings ----------

/** A step as a small sign, about `s` across. Also used in the dock. */
export function drawStep(g: G, kind: StepKind, x: number, y: number, s: number, ink: string) {
  g.save(); g.translate(x, y); g.scale(s / 20, s / 20);
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 2.3; g.lineCap = "round"; g.lineJoin = "round";
  const line = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  switch (kind) {
    case "read": g.lineWidth = 1.9; g.beginPath(); g.moveTo(-8, -3); g.lineTo(-5, -6.5); g.lineTo(8, -6.5); g.lineTo(8, 6.5); g.lineTo(-8, 6.5); g.closePath(); g.stroke(); for (const [a, b] of [[-4, -2], [1, -2], [4.5, 2.5], [-1.5, 2.5]]) g.fillRect(a - 1, b - 1.6, 2, 3.2); break;
    case "find": g.beginPath(); g.arc(-1.8, -1.8, 5.6, 0, TAU); g.stroke(); g.lineWidth = 3; line(2.6, 2.6, 7.6, 7.6); break;
    case "add": g.lineWidth = 3; line(0, -7, 0, 7); line(-7, 0, 7, 0); break;
    case "multiply": g.lineWidth = 3; line(-5.4, -5.4, 5.4, 5.4); line(5.4, -5.4, -5.4, 5.4); break;
    case "compare": line(-7.4, -3.6, 7.4, -3.6); line(4, -7, 7.4, -3.6, 4, -0.4); line(7.4, 4, -7.4, 4); line(-4, 0.8, -7.4, 4, -4, 7.4); break;
    case "keep": line(0, -7.5, 0, 2.6); line(-4, -1, 0, 3, 4, -1); line(-7.6, 2.4, -7.6, 7.2, 7.6, 7.2, 7.6, 2.4); break;
    case "print": g.lineWidth = 1.9; g.strokeRect(-6, -8, 12, 16); line(-3, -4, 3, -4); line(-3, -0.4, 3, -0.4); line(-3, 3.2, 0.6, 3.2); break;
  }
  g.restore();
}
const icons = new Map<string, string>();
export function stepIcon(kind: StepKind, ink: string): string {
  const key = kind + ink;
  if (!icons.has(key)) { const [c, g] = canvas(20, 20, 3, 1); drawStep(g, kind, 10, 10, 18, ink); icons.set(key, c.toDataURL()); }
  return icons.get(key)!;
}

const drums = new Map<string, HTMLCanvasElement>();
/** The housing and the drum itself, painted once for each size and kept while the game runs. */
function drumPicture(R: number, rows: number): HTMLCanvasElement {
  const key = `${Math.round(R)}:${rows}`;
  let c = drums.get(key);
  if (!c) { if (drums.size > 3) drums.clear(); drums.set(key, (c = bakeDrum(R, rows))); }
  return c;
}
function bakeDrum(R: number, rows: number): HTMLCanvasElement {
  const M = 40, [c, g] = canvas(R * 2 + M * 2, R * 2 + M * 2, 1.5, 0);
  g.translate(R + M, R + M);
  // painted steel ring
  g.save(); g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 30; g.shadowOffsetY = 18; g.fillStyle = "#1c2f2d"; g.beginPath(); g.arc(0, 0, R + 24, 0, TAU); g.fill(); g.restore();
  g.fillStyle = lin(g, -R, -R, R, R, [0, "#6f958c"], [0.35, "#41625b"], [0.7, "#2b4641"], [1, "#4d6f68"]); g.beginPath(); g.arc(0, 0, R + 24, 0, TAU); g.fill();
  const n = noise(1949);
  g.save(); g.clip(); for (const col of ["rgba(210,240,230,0.09)", "rgba(0,0,0,0.14)"]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < R * 6; i++) { const a = n() * TAU, q = R + n() * 24, d = 0.9 + n() * 1.3; g.rect(Math.cos(a) * q, Math.sin(a) * q, d, d); } g.fill(); } g.restore();
  g.lineWidth = 2.6; g.strokeStyle = lin(g, -R, -R, R, R, [0, "#f3faf8"], [0.5, "#7c918d"], [1, "#d7e4e1"]); g.beginPath(); g.arc(0, 0, R + 23, 0, TAU); g.stroke();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16, x = Math.cos(a) * (R + 14), y = Math.sin(a) * (R + 14); g.fillStyle = rad(g, x - 1, y - 1.5, 5, [0, "#f4f8f7"], [1, "#5f716d"]); g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill(); g.strokeStyle = "#22302e"; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 2.4, y - 1); g.lineTo(x + 2.4, y + 1); g.stroke(); }
  // magnetic coating, with the sheen of something turned on a lathe
  const sheen = g.createConicGradient(0.6, 0, 0);
  ["#3b1f12", "#7a4527", "#3a1e12", "#2b150c", "#8a5230", "#3f2213", "#2c160d", "#6b3b21", "#3b1f12"].forEach((k, i) => sheen.addColorStop(i / 8, k));
  g.fillStyle = sheen; g.beginPath(); g.arc(0, 0, R + 4, 0, TAU); g.fill();
  for (let r = 40; r < R + 3; r += 2.1) { g.strokeStyle = `rgba(${n() > 0.5 ? "255,205,160" : "0,0,0"},${0.03 + n() * 0.07})`; g.lineWidth = 0.7; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  g.strokeStyle = "rgba(0,0,0,0.75)"; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R + 3, 0, TAU); g.stroke();
  g.fillStyle = rad(g, 0, 0, R, [0, "rgba(6,4,3,0.92)"], [0.62, "rgba(8,5,3,0.8)"], [0.86, "rgba(10,6,4,0.35)"], [1, "rgba(0,0,0,0)"]); g.beginPath(); g.arc(0, 0, R + 2, 0, TAU); g.fill();
  // empty places
  for (let ring = 0; ring < rows; ring++) for (let i = 0; i < DRUM; i++) {
    const a = (i / DRUM) * TAU - TAU / 4, w = cardW(R, ring), h = CARD_H - 4;
    g.save(); g.rotate(a + TAU / 4); g.translate(0, -ringRadius(R, ring)); g.fillStyle = "rgba(0,0,0,0.42)"; rr(g, -w / 2, -h / 2, w, h, 3); g.fill(); g.strokeStyle = "rgba(255,214,170,0.13)"; g.lineWidth = 1; g.stroke(); g.restore();
  }
  return c;
}
const CARD_H = 42;
const ringRadius = (R: number, ring: number) => R - CARD_H / 2 - 4 - ring * (CARD_H + 5);
const cardW = (R: number, ring: number) => Math.min(31, ((ringRadius(R, ring) - 10) * TAU) / DRUM - 3);

// ---------- the scene ----------

export class DrumScene {
  private time = 0;
  private w = 0;
  private h = 0;
  private layer = document.createElement("canvas"); // the drum with everything that rests on it
  private layerKey = "";
  private moving = true;
  private at = 0; // places the arm has gone since the program began
  private read = -1;
  private flash: Record<string, number> = {};
  private pointer: { x: number; y: number } | null = null;
  private drag: { id: RoutineId; i: number; place: number | null; x0: number; y0: number; moved: boolean } | null = null;
  private seen = new Map<string, { x: number; y: number; a: number }>(); // cards glide to their places
  private won = -9;
  private shown = "";
  constructor(private client: GameClient) {}

  private get lib() { return this.client.state.library; }
  private get id(): RoutineId | null { const id = this.client.ui.program; return id && this.lib.cards[id] ? id : null; }
  private get R() { return Math.min(this.w / 2 - 36, this.h / 2 - 34); }
  private spot(place: number) { const a = (angle(place) / DRUM) * TAU - TAU / 4, r = ringRadius(this.R, Math.floor(place / DRUM)); return { x: this.w / 2 + Math.cos(a) * r, y: this.h / 2 + Math.sin(a) * r, a: a + TAU / 4 }; }
  /** The place under a point, or null off the rim. */
  private placeAt(x: number, y: number): number | null {
    const dx = x - this.w / 2, dy = y - this.h / 2, r = Math.hypot(dx, dy), room = rings(this.client.game);
    if (r > this.R + 26 || r < ringRadius(this.R, room - 1) - CARD_H) return null;
    const ring = room > 1 && r < (ringRadius(this.R, 0) + ringRadius(this.R, 1)) / 2 ? 1 : 0;
    return ring * DRUM + ((Math.round(((Math.atan2(dy, dx) + TAU / 4) / TAU) * DRUM) % DRUM) + DRUM) % DRUM;
  }

  cursor() { if (this.drag?.moved) return "grabbing"; const p = this.pointer && this.placeAt(this.pointer.x, this.pointer.y), c = p !== null && p !== undefined ? drumMap(this.lib).get(p) : null; return c ? "grab" : "default"; }
  move(x: number, y: number) {
    this.pointer = { x, y };
    const d = this.drag;
    if (!d) return;
    if (Math.hypot(x - d.x0, y - d.y0) > 5) d.moved = true;
    const place = this.placeAt(x, y);
    if (d.moved && place !== d.place) { d.place = place; if (place !== null) audio.play("click"); }
  }
  down(x: number, y: number) {
    this.move(x, y);
    const place = this.placeAt(x, y), card = place === null ? null : drumMap(this.lib).get(place);
    if (!card) return;
    if (card.id !== this.id) { this.client.ui.program = card.id; this.client.notify(); }
    this.drag = { ...card, place, x0: x, y0: y, moved: false };
  }
  up() {
    const d = this.drag;
    this.drag = null;
    if (!d?.moved || d.place === null) return;
    this.client.changeDrum(() => moveCard(this.client.game, d.id, d.i, d.place!), "place");
  }

  /** The program as it would be if the card in hand were dropped now. */
  private plan(id: RoutineId): number[] {
    const own = this.lib.cards[id]!, d = this.drag;
    if (!d?.moved || d.place === null || d.id !== id) return own;
    const swap = own.indexOf(d.place);
    return own.map((p, i) => (i === d.i ? d.place! : i === swap ? own[d.i] : p));
  }

  frame(g: G, w: number, h: number, dt: number) {
    this.w = w; this.h = h; this.time += dt;
    const { client } = this, still = client.settings.reducedEffects, R = this.R, cx = w / 2, cy = h / 2, id = this.id;
    g.clearRect(0, 0, w, h);
    if (!id) { this.rest(g, null, [], dt); this.empty(g, cx, cy); return; }

    const places = this.plan(id), way = legs(id, places), total = way.reduce((a, l) => a + l.work + l.wait, 0), n = turnsFor(id, places), best = bestTurns(id), core = inCore(client.game, id);
    if (this.shown !== id) { this.shown = id; this.at = 0; this.read = -1; }
    // the arm: about two seconds for a turn, quicker for a program that needs many
    const before = this.at;
    if (!still && !this.drag?.moved) this.at = (this.at + (dt * DRUM) / Math.max(1.15, 2.3 - n * 0.14)) % total;
    let sum = 0, now = 0, waiting = false;
    way.forEach((l, i) => { if (this.at >= sum) { now = i; waiting = this.at - sum > l.work; } sum += l.work + l.wait; });
    if (!still && (now !== this.read || this.at < before)) { this.read = now; this.flash[id + now] = 1; if (!document.hidden) audio.note(NOTE[ROUTINE_MAP[id].steps[now]]); }
    for (const k in this.flash) this.flash[k] = Math.max(0, this.flash[k] - dt * 2.4);

    this.rest(g, id, places, dt);
    places.forEach((p, i) => { if ((this.flash[id + i] ?? 0) > 0.02 && this.drag?.i !== i) { const q = this.spot(p); this.card(g, id, i, q.x, q.y, q.a, cardW(R, Math.floor(p / DRUM)), true, 0); } });
    this.held(g, id);
    if (!core) this.arm(g, cx, cy, angle(places[0]) + this.at, waiting, still);
    this.hints(g, id, places, way);
    if (n === best && this.won < 0 && client.ui.drumWon === id) this.won = this.time;
    if (this.won > 0) { const k = (this.time - this.won) / 1.1; if (k > 1) { this.won = -9; client.ui.drumWon = null; } else { g.strokeStyle = `rgba(109,255,156,${(1 - k) * 0.8})`; g.lineWidth = 3 + 12 * (1 - k); g.beginPath(); g.arc(cx, cy, 60 + (R - 40) * k, 0, TAU); g.stroke(); } }
  }

  /** Drum, spiral, resting cards and the number in the middle. Drawn anew only when one of them changes or glides. */
  private rest(g: G, id: RoutineId | null, places: number[], dt: number) {
    const { w, h, R } = this, room = rings(this.client.game), dpr = g.getTransform().a, held = this.drag?.moved && this.drag.id === id ? this.drag.i : -1, core = !!id && inCore(this.client.game, id);
    const key = [w, h, dpr, room, id, held, core, t("prg.turns"), JSON.stringify(places), JSON.stringify(this.lib.cards)].join("|");
    if (key !== this.layerKey || this.moving) {
      const c = this.layer;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const l = c.getContext("2d")!, pic = drumPicture(R, room), S = pic.width / 1.5;
      l.setTransform(dpr, 0, 0, dpr, 0, 0); l.clearRect(0, 0, w, h);
      l.drawImage(pic, w / 2 - S / 2, h / 2 - S / 2, S, S);
      this.moving = false;
      if (id) this.spiral(l, w / 2, h / 2, places, legs(id, places), turnsFor(id, places), ROUTINE_COLOR[id], core);
      for (const key of Object.keys(this.lib.cards) as RoutineId[]) if (key !== id) this.lib.cards[key]!.forEach((p, i) => { const q = this.glide(key + i, p, dt); this.card(l, key, i, q.x, q.y, q.a, cardW(R, Math.floor(p / DRUM)), !id, 0, false); });
      if (id) places.forEach((p, i) => { if (i === held) return; const q = this.glide(id + i, p, dt); this.card(l, id, i, q.x, q.y, q.a, cardW(R, Math.floor(p / DRUM)), true, 0, false); });
      if (id) this.numbers(l, w / 2, h / 2, turnsFor(id, places), bestTurns(id), core);
      this.layerKey = key;
    }
    g.drawImage(this.layer, 0, 0, w, h);
  }

  private inner() { return ringRadius(this.R, rings(this.client.game) - 1) - CARD_H / 2 - 11; }
  /** Radius of the arm's way after a number of places. */
  private wind(s: number, n: number) { const out = this.inner(), low = Math.max(58, this.R * 0.3), step = Math.min(17, (out - low) / Math.max(1, n)); return out - (s / DRUM) * step; }

  private spiral(g: G, cx: number, cy: number, places: number[], way: ReturnType<typeof legs>, n: number, color: string, core: boolean) {
    const start = angle(places[0]);
    let s = 0;
    const trace = (from: number, to: number) => { g.beginPath(); for (let q = from; ; q = Math.min(to, q + 0.35)) { const a = ((start + q) / DRUM) * TAU - TAU / 4, r = this.wind(q, n); if (q === from) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); if (q >= to) break; } g.stroke(); };
    g.lineCap = "round";
    for (const l of way) {
      g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 9; trace(s, s + l.work);
      g.strokeStyle = color; g.lineWidth = 5.5; trace(s, s + l.work);
      g.strokeStyle = "rgba(255,255,255,0.45)"; g.lineWidth = 1.2; trace(s, s + l.work);
      if (l.wait && !core) { g.strokeStyle = WAIT; g.globalAlpha = 0.85; g.lineWidth = 2.4; g.setLineDash([1.5, 7]); trace(s + l.work + 0.5, s + l.work + l.wait - 0.3); g.setLineDash([]); g.globalAlpha = 1; }
      s += l.work + l.wait;
    }
  }

  private arm(g: G, cx: number, cy: number, place: number, waiting: boolean, still: boolean) {
    if (still) return;
    const a = (place / DRUM) * TAU - TAU / 4, r = this.R + 6, col = waiting ? WAIT : "#fff2cf";
    g.save(); g.translate(cx, cy); g.rotate(a);
    const beam = g.createLinearGradient(50, 0, r, 0); beam.addColorStop(0, "rgba(255,240,205,0)"); beam.addColorStop(1, waiting ? "rgba(255,90,74,0.55)" : "rgba(255,240,205,0.6)");
    g.strokeStyle = beam; g.lineWidth = 2.4; g.beginPath(); g.moveTo(52, 0); g.lineTo(r, 0); g.stroke();
    g.fillStyle = lin(g, 0, -8, 0, 8, [0, "#f2f7f5"], [0.5, "#8b9d99"], [1, "#4b5b57"]); rr(g, r - 1, -8, 19, 16, 3); g.fill(); g.strokeStyle = "#1c2826"; g.lineWidth = 1; g.stroke();
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 12; g.beginPath(); g.arc(r + 1, 0, 3, 0, TAU); g.fill();
    g.restore();
    const q = this.wind(this.at, turnsFor(this.id!, this.plan(this.id!))); g.save(); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 16; g.beginPath(); g.arc(cx + Math.cos(a) * q, cy + Math.sin(a) * q, waiting ? 4 : 5.5, 0, TAU); g.fill(); g.restore();
  }

  private card(g: G, id: RoutineId, i: number, x: number, y: number, a: number, w: number, bright: boolean, lift: number, lit = true) {
    const k = lit ? this.flash[id + i] ?? 0 : 0, h = CARD_H, col = ROUTINE_COLOR[id];
    g.save(); g.translate(x, y); g.rotate(a); g.scale(1 + lift * 0.18 + k * 0.1, 1 + lift * 0.18 + k * 0.1); g.globalAlpha = bright ? 1 : 0.42;
    g.fillStyle = "rgba(0,0,0,0.5)"; rr(g, -w / 2 + 1 + lift * 4, -h / 2 + 2 + lift * 8, w, h, 3); g.fill();
    g.fillStyle = lin(g, 0, -h / 2, 0, h / 2, [0, "#fbf3dc"], [1, "#dccba0"]); g.beginPath(); g.moveTo(-w / 2 + 6, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.lineTo(-w / 2, -h / 2 + 6); g.closePath(); g.fill();
    g.fillStyle = col; g.fillRect(-w / 2, h / 2 - 5, w, 5);
    if (k > 0) { g.fillStyle = `rgba(255,255,255,${k * 0.7})`; g.fillRect(-w / 2, -h / 2 + 6, w, h - 11); }
    // number and sign stay upright, wherever the card sits
    g.save(); g.translate(0, -h / 2 + 10); g.rotate(-a); g.fillStyle = "#4a3a22"; g.font = "700 10.5px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(i + 1), 0, 0.5); g.restore();
    g.save(); g.translate(0, 4.5); g.rotate(-a); drawStep(g, ROUTINE_MAP[id].steps[i], 0, 0, Math.min(17, w * 0.62), "#2b2114"); g.restore();
    g.restore();
  }
  /** The card in the player's hand. */
  private held(g: G, id: RoutineId) {
    const d = this.drag?.moved && this.drag.id === id ? this.drag : null, q = this.pointer;
    if (!d || !q) return;
    const s = this.seen.get(id + d.i)!;
    s.x = q.x; s.y = q.y; if (d.place !== null) s.a = this.spot(d.place).a;
    this.moving = true; // it glides to its place once it is let go
    this.card(g, id, d.i, q.x, q.y, s.a, cardW(this.R, 0), true, 1);
  }
  private glide(key: string, place: number, dt: number) {
    const to = this.spot(place), s = this.seen.get(key);
    if (!s) { this.seen.set(key, { ...to }); return to; }
    const e = 1 - Math.exp(-dt * 14); let da = to.a - s.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.hypot(to.x - s.x, to.y - s.y) + Math.abs(da) * 20 < 0.4) { Object.assign(s, to); return s; }
    this.moving = true;
    s.x += (to.x - s.x) * e; s.y += (to.y - s.y) * e; s.a += da * e;
    return s;
  }

  private numbers(g: G, cx: number, cy: number, n: number, best: number, core: boolean) {
    const good = n === best || core, col = good ? READY : n > best * 2 ? WAIT : "#ffc24d";
    g.save(); g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(6,4,3,0.7)"; g.beginPath(); g.arc(cx, cy, 53, 0, TAU); g.fill();
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 18; g.font = `700 ${n > 9 ? 44 : 52}px 'Chakra Petch', sans-serif`; g.fillText(core ? "0" : String(n), cx, cy - 6); g.shadowBlur = 0;
    g.fillStyle = "#d8c8a6"; g.font = "500 11.5px 'IBM Plex Mono', monospace"; g.fillText(t(core ? "prg.no_wait" : n === 1 ? "prg.turn" : "prg.turns"), cx, cy + 27);
    g.restore();
  }

  /** While a card is in hand: the place where it would be read at once, and how long the machine waits where it is held. */
  private hints(g: G, id: RoutineId, places: number[], way: ReturnType<typeof legs>) {
    const steps = ROUTINE_MAP[id].steps, d = this.drag?.moved && this.drag.id === id ? this.drag : null, map = drumMap(this.lib);
    let i = d?.i ?? -1;
    if (i < 0 && this.pointer) { const p = this.placeAt(this.pointer.x, this.pointer.y), c = p === null ? null : map.get(p); if (c?.id === id) i = c.i; }
    // without a card in hand, point at the one that waits longest
    const worst = way.reduce((a, l, k) => (l.wait > way[a].wait ? k : a), 0), next = i >= 0 ? i : way[worst].wait > 8 ? (worst + 1) % steps.length : -1;
    if (next < 0 || inCore(this.client.game, id)) return;
    const ready = readyAt(this.client.game, id, next), wait = way[(next + steps.length - 1) % steps.length].wait, pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    for (let ring = 0; ring < rings(this.client.game); ring++) {
      const q = this.spot(ring * DRUM + ready), w = cardW(this.R, ring), taken = map.get(ring * DRUM + ready), busy = taken && !(taken.id === id && taken.i === next);
      g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.strokeStyle = busy ? "rgba(255,194,77,0.9)" : READY; g.globalAlpha = i >= 0 ? 1 : 0.55 + 0.4 * pulse; g.lineWidth = 2.6; g.shadowColor = busy ? "#ffc24d" : READY; g.shadowBlur = 10 + pulse * 8; rr(g, -w / 2 - 3, -CARD_H / 2 - 3, w + 6, CARD_H + 6, 5); g.stroke(); g.restore();
    }
    const label = (x: number, y: number, text: string, col: string) => { g.font = "600 12px 'IBM Plex Mono', monospace"; const m = g.measureText(text).width + 18, X = Math.max(m / 2 + 6, Math.min(this.w - m / 2 - 6, x)); g.fillStyle = "rgba(16,11,7,0.95)"; rr(g, X - m / 2, y - 12, m, 24, 4); g.fill(); g.strokeStyle = col; g.lineWidth = 1.3; g.stroke(); g.fillStyle = col; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, X, y + 0.5); };
    if (i >= 0) { const at = d && this.pointer ? this.pointer : this.spot(places[i]), y = at.y > this.h / 2 ? at.y - 46 : at.y + 46; label(at.x, y, wait ? t("prg.waits", { n: wait }) : t("prg.in_time"), wait ? (wait > DRUM / 2 ? WAIT : "#ffc24d") : READY); }
    else { const q = this.spot(ready), a = q.a - TAU / 4, r = this.R - CARD_H - 44; label(this.w / 2 + Math.cos(a) * r, this.h / 2 + Math.sin(a) * r, t("prg.put_here", { n: next + 1 }), READY); }
  }

  private empty(g: G, cx: number, cy: number) {
    g.fillStyle = "#d8c8a6"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "500 13px 'IBM Plex Mono', monospace"; g.fillText(t("prg.empty"), cx, cy);
  }
}
