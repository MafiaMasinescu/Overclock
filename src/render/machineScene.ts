import { audio } from "../audio/audio";
import { getLang, modName, t } from "../i18n";
import { fmtNum } from "../sim/format";
import { JACKS, PEOPLE, plug, powered, printed, PRINT_TICKS, prologueHint, tablesDone, trail, unplug, valueAfter, type JackId, type PanelCable, type Wiring } from "../sim/prologue";
import { bakeModule } from "./art";
import { cabinet } from "./looks/tube";
import { BAKE, brass, canvas, lin, PAD, PAL, rad, rr, TILE } from "./paint";
import { drawPerson } from "./office";
import { AMBER, CYAN, drawHall, ease, glow, marker, plate, Scene, TAU, type G, type Point } from "./scene";

// The borrowed machine. Its units are the very parts the player buys for the hall a minute later, twice as large.

const S = 2, STRIP = 40;
type UnitId = "mains" | "bus" | "control" | "table" | "mult" | "acc" | "print";
interface Unit { def: string | null; x: number; y: number; w: number; h: number }
const unit = (def: string | null, x: number, y: number, w: number, h: number): Unit => ({ def, x, y, w: w * TILE * S, h: h * TILE * S });
const UNITS: Record<UnitId, Unit> = {
  control: unit("master-programmer", 124, 62, 1, 2), mult: unit("tube-multiplier", 380, 62, 3, 2), print: unit(null, 800, 62, 2, 2),
  mains: unit("mains-feed", 38, 366, 2, 2), bus: unit("distribution-panel", 300, 454, 1, 1), acc: unit("tube-accumulator", 500, 366, 2, 2), table: unit("function-table", 846, 366, 1, 2),
};
const IDS = Object.keys(UNITS) as UnitId[];
const unitOf = (j: JackId) => j.split(".")[0] as UnitId;

const stripWidth = (u: Unit) => (u === UNITS.control || u === UNITS.table ? 160 : u.w - 10);

/** Sockets sit on a brass strip under their unit: numbers go in on the left and come out on the right. */
function jackPoint(j: JackId): Point {
  const u = UNITS[unitOf(j)], both = `${unitOf(j)}.in` in JACKS && `${unitOf(j)}.out` in JACKS;
  return { x: u.x + u.w / 2 + (both ? stripWidth(u) * (JACKS[j].dir === "in" ? -0.27 : 0.27) : 0), y: u.y + u.h + 21 };
}
const JACK_IDS = Object.keys(JACKS) as JackId[];
const COLOR = { power: { dark: "#5e2608", main: "#e0702a", glow: AMBER }, data: { dark: "#0d3b4a", main: "#35b4d8", glow: CYAN } };

function bakePrinter(): HTMLCanvasElement {
  const [c, g] = canvas(2 * TILE, 2 * TILE, BAKE, PAD), W = 2 * TILE;
  cabinet(g, W, W, "io", "PRINT");
  g.fillStyle = "#0a0908"; rr(g, 7, 7, W - 14, 58, 2.5); g.fill();
  g.fillStyle = lin(g, 0, 60, 0, 70, [0, "#aebcc4"], [0.5, "#59646b"], [1, "#22282c"]); rr(g, 9, 61, W - 18, 7, 3.5); g.fill();
  for (let i = 0; i < 22; i++) { g.fillStyle = i % 2 ? "#cfd6d8" : "#7a858b"; g.fillRect(12 + i * 3, 69.5, 1.6, 4.5); }
  g.fillStyle = brass(g, 8, 74, 10, 6); for (const x of [10, W - 16]) { g.beginPath(); g.arc(x + 3, 77, 2.6, 0, TAU); g.fill(); }
  return c;
}

/** A cable that hangs and swings between two points. */
class Rope {
  private pts: { x: number; y: number; ox: number; oy: number }[];
  constructor(a: Point, b: Point) { this.pts = Array.from({ length: 16 }, (_, i) => { const k = i / 15, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k; return { x, y, ox: x, oy: y }; }); }
  step(a: Point, b: Point, dt: number) {
    const n = this.pts.length, rest = (Math.hypot(b.x - a.x, b.y - a.y) * 1.05 + 22) / (n - 1), k = Math.min(1, dt * 60);
    for (const p of this.pts) { const vx = (p.x - p.ox) * 0.93, vy = (p.y - p.oy) * 0.93; p.ox = p.x; p.oy = p.y; p.x += vx; p.y += vy + 0.55 * k; }
    for (let it = 0; it < 14; it++) {
      const e = this.pts[n - 1], s = this.pts[0];
      s.x = a.x; s.y = a.y; e.x = b.x; e.y = b.y;
      for (let i = 0; i + 1 < n; i++) {
        const p = this.pts[i], q = this.pts[i + 1], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
        if (d <= rest) continue;
        const m = (d - rest) / d / 2;
        p.x += dx * m; p.y += dy * m; q.x -= dx * m; q.y -= dy * m;
      }
    }
    this.pts[0].x = a.x; this.pts[0].y = a.y; this.pts[n - 1].x = b.x; this.pts[n - 1].y = b.y;
  }
  at(k: number): Point { const f = Math.max(0, Math.min(0.9999, k)) * (this.pts.length - 1), i = Math.floor(f), a = this.pts[i], b = this.pts[i + 1]; return { x: a.x + (b.x - a.x) * (f - i), y: a.y + (b.y - a.y) * (f - i) }; }
  private trace(g: G, dx: number, dy: number) {
    const p = this.pts; g.beginPath(); g.moveTo(p[0].x + dx, p[0].y + dy);
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i].x + dx, p[i].y + dy, (p[i].x + p[i + 1].x) / 2 + dx, (p[i].y + p[i + 1].y) / 2 + dy);
    g.lineTo(p[p.length - 1].x + dx, p[p.length - 1].y + dy);
  }
  draw(g: G, kind: "power" | "data") {
    const c = COLOR[kind];
    g.lineCap = "round"; g.lineJoin = "round";
    this.trace(g, 5, 11); g.strokeStyle = "rgba(0,0,0,0.42)"; g.lineWidth = 9; g.stroke();
    this.trace(g, 0, 0); g.strokeStyle = c.dark; g.lineWidth = 8.5; g.stroke();
    this.trace(g, 0, 0); g.strokeStyle = c.main; g.lineWidth = 5; g.stroke();
    this.trace(g, -1, -1.4); g.strokeStyle = "rgba(255,255,255,0.38)"; g.lineWidth = 1.3; g.stroke();
  }
}

export class MachineScene extends Scene {
  private printer = bakePrinter();
  private ropes = new Map<string, Rope>(); // by the input they end in; "" is the one in hand
  private hand: { from: JackId; start: Point; sticky: boolean } | null = null;
  private heat: Record<string, number> = {}; // how recently a unit did something
  private rows = 0;
  private landed = 0;
  private warm = 0;
  private left: number | null = null; // when it was rolled out again

  private get ready() { return this.time > 1.9; }
  private jackAt(q: Point, r = 24): JackId | null { return JACK_IDS.find((j) => { const p = jackPoint(j); return Math.hypot(p.x - q.x, p.y - q.y) < r; }) ?? null; }
  private get still() { return this.p.phase === "panel" && !this.p.run && this.ready; }

  cursor() { return this.hand ? "grabbing" : this.still && this.pointer && this.jackAt(this.pointer) ? "grab" : "default"; }
  down(q: Point) {
    if (!this.still) return;
    const j = this.jackAt(q, this.hand ? 34 : 24);
    if (this.hand) { this.drop(j); return; }
    if (!j) return;
    const held = this.p.cables.find((c) => c.to === j);
    if (held) { // pull the plug and keep it in hand
      const rope = this.ropes.get(j);
      this.client.cmd(unplug(this.client.game, j), "remove");
      this.ropes.delete(j);
      if (rope) this.ropes.set("", rope);
      this.hand = { from: held.from, start: q, sticky: false };
    } else { this.hand = { from: j, start: q, sticky: false }; audio.play("click"); }
  }
  up(q: Point) {
    const h = this.hand;
    if (!h || h.sticky) return;
    if (Math.hypot(q.x - h.start.x, q.y - h.start.y) < 6) { if (this.ropes.has("") && this.jackAt(q) !== h.from) this.letGo(); else h.sticky = true; return; }
    this.drop(this.jackAt(q, 34));
  }
  private letGo() { this.hand = null; this.ropes.delete(""); }
  private drop(j: JackId | null) {
    const from = this.hand!.from, rope = this.ropes.get("");
    if (j && j !== from && this.client.cmd(plug(this.client.game, from, j), "relay") && rope) {
      const to = JACKS[j].dir === "in" ? j : from;
      this.ropes.set(to, JACKS[j].dir === "in" ? rope : new Rope(jackPoint(j), jackPoint(from)));
      this.heat[unitOf(j)] = this.heat[unitOf(from)] = 1;
    }
    this.letGo();
  }

  protected onEvent(kind: string, e: Record<string, string | number>) {
    if (kind === "PRO_FAULT") audio.play("reject");
    if (kind === "PRO_RUN") this.rows = 0;
    if (kind === "PRO_WON") { this.popup(UNITS.print.x + 88, 40, "+$" + e.pay, "#8dffb4", 26); audio.play("benchmarkPass"); }
  }

  /** How deep into the machine each cable lies, counted from the programmer, and what travels on it. */
  private hops(): { cable: PanelCable; depth: number }[] {
    const cables = this.p.cables.filter((c) => JACKS[c.from].kind === "data"), out: { cable: PanelCable; depth: number }[] = [], seen = new Set<string>(["control"]);
    let front = ["control"];
    for (let depth = 0; front.length && depth < 8; depth++) {
      const next: string[] = [];
      for (const c of cables) if (front.includes(unitOf(c.from)) && (unitOf(c.from) !== "control" || c.to === "table.in")) { out.push({ cable: c, depth }); if (!seen.has(unitOf(c.to))) { seen.add(unitOf(c.to)); next.push(unitOf(c.to)); } }
      front = next;
    }
    return out;
  }

  protected paint(g: G, dt: number) {
    const p = this.p, time = this.time, on = powered(p) || p.phase === "won";
    this.warm += ((on ? 1 : 0) - this.warm) * Math.min(1, dt * 1.1);
    drawHall(g, time, 0.1 + this.warm * 0.06, this.reduced);
    glow(g, 528, 340, 1500, AMBER, this.warm * 0.17);
    for (const id of IDS) this.heat[id] = Math.max(0, (this.heat[id] ?? 0) - dt * 2.6);

    IDS.forEach((id, i) => {
      const out = this.left === null ? 0 : ease((time - this.left - i * 0.05) / 0.5), k = ease((time - 0.15 - i * 0.16) / 0.55) * (1 - out);
      if (k >= 1 && this.landed <= i) { this.landed = i + 1; audio.play("place"); }
      if (k <= 0) return;
      const u = UNITS[id];
      g.save(); g.globalAlpha = Math.min(1, k * 2); g.translate((1006 - u.x) * (1 - k), (-90 - u.y) * (1 - k) * 0.6); this.paintUnit(g, id, u); g.restore();
    });
    if (p.phase === "done" && this.left === null) this.left = time;
    if (!this.ready || this.left !== null) { this.paintPeople(g); return; }
    this.paintRun(g, dt);
    this.paintPeople(g);
    this.paintHints(g);
  }

  private paintUnit(g: G, id: UnitId, u: Unit) {
    const p = this.p, warm = id === "mains" ? 1 : this.warm, busy = this.heat[id], run = !!p.run && !p.run.wiring.fault || p.phase === "won";
    // jack strip
    const sw = stripWidth(u), sx = u.x + (u.w - sw) / 2;
    g.fillStyle = "rgba(0,0,0,0.55)"; rr(g, sx + 1, u.y + u.h - 2, sw + 2, STRIP + 7, 5); g.fill();
    g.fillStyle = lin(g, 0, u.y + u.h - 6, 0, u.y + u.h + STRIP, [0, "#2c2117"], [1, "#150f09"]); rr(g, sx, u.y + u.h - 8, sw, STRIP + 8, 5); g.fill();
    g.strokeStyle = brass(g, sx, u.y + u.h, sw, STRIP); g.lineWidth = 2; g.stroke();
    if (!u.def) this.paintPrinter(g, u);
    else {
      const m = bakeModule(u.def), at = (c: HTMLCanvasElement) => g.drawImage(c, u.x - PAD * S, u.y - PAD * S, (c.width / BAKE) * S, (c.height / BAKE) * S);
      at(m.body);
      const flick = this.reduced ? 1 : 0.94 + 0.06 * Math.sin(this.time * 7 + u.x);
      g.globalCompositeOperation = "lighter";
      m.lit.forEach((l, i) => { g.globalAlpha = Math.min(1, warm * flick * (0.5 + 0.45 * busy + (run ? 0.2 : 0) + 0.05 * Math.sin(this.time * (5 + i * 2)))); at(l); });
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      if (m.lit.length) glow(g, u.x + u.w / 2, u.y + u.h / 2, u.w * 2.3, AMBER, warm * (0.2 + busy * 0.22));
      m.anchors.lamps.forEach((l, i) => { const k = run ? (Math.sin(this.time * 13 + i * 2.1) > 0 ? 1 : 0.1) : busy > 0.05 ? (Math.sin(this.time * 24 + i * 1.7) > 0 ? busy : 0.1) : i % 5 ? 0.06 : 0.5; glow(g, u.x + l.x * S, u.y + l.y * S, 22, id === "table" ? [208, 168, 255] : AMBER, warm * k); });
      m.anchors.dials.forEach((d, i) => {
        const a = (run ? this.time * (7 - i * 2) : Math.floor(this.rows / 10 ** i) * 0.628) - 0.8, x = u.x + d.x * S, y = u.y + d.y * S, r = d.r * S;
        g.strokeStyle = "#a8321e"; g.lineWidth = 3; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); g.fillStyle = "#2a2014"; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill();
      });
    }
    // sockets
    const h = this.hand, H = h && JACKS[h.from];
    for (const j of JACK_IDS) {
      if (unitOf(j) !== id) continue;
      const q = jackPoint(j), J = JACKS[j], fits = !!H && J.kind === H.kind && J.dir !== H.dir && unitOf(j) !== unitOf(h!.from), hot = this.pointer && Math.hypot(this.pointer.x - q.x, this.pointer.y - q.y) < 30;
      g.fillStyle = rad(g, q.x - 3, q.y - 4, 15, [0, "#f0d294"], [0.6, "#a87c3e"], [1, "#4e361a"]); g.beginPath(); g.arc(q.x, q.y, 11.5, 0, TAU); g.fill();
      g.strokeStyle = COLOR[J.kind].main; g.lineWidth = 2.4; g.beginPath(); g.arc(q.x, q.y, 9, 0, TAU); g.stroke();
      g.fillStyle = "#050403"; g.beginPath(); g.arc(q.x, q.y, 6, 0, TAU); g.fill();
      if (fits) { const k = 0.5 + 0.5 * Math.sin(this.time * 6); g.strokeStyle = hot ? "#6dff9c" : `rgba(255,240,200,${0.45 + 0.5 * k})`; g.lineWidth = 2.4; g.beginPath(); g.arc(q.x, q.y, 15 + k * 3, 0, TAU); g.stroke(); glow(g, q.x, q.y, 70, COLOR[J.kind].glow, 0.4 + 0.3 * k); }
      // a small arrow says which way the numbers go
      const text = j === "control.in" ? "pro.jack.ready" : j === "control.out" || j === "table.in" ? "pro.jack.row" : "pro.jack." + J.dir;
      g.fillStyle = fits || (hot && !h) ? "#fff2cf" : "#cbb68d"; g.font = "500 11px 'IBM Plex Mono', monospace"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText((J.dir === "in" ? "▸ " : "") + t(text) + (J.dir === "out" ? " ▸" : ""), q.x, u.y + u.h + STRIP + 14);
    }
  }

  private paintPrinter(g: G, u: Unit) {
    const p = this.p, busy = this.heat.print, x = u.x + 24, y = u.y + 17, w = u.w - 48, h = 110;
    g.drawImage(this.printer, u.x - PAD * S, u.y - PAD * S, (this.printer.width / BAKE) * S, (this.printer.height / BAKE) * S);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const wiring = p.run?.wiring ?? (p.phase === "won" || p.lastFault ? this.lastWiring : null), many = tablesDone(p), roll = many ? (this.time * 260) % 16 : 0;
    g.fillStyle = lin(g, x, 0, x + w, 0, [0, "#d9cba4"], [0.12, "#f6edd3"], [0.88, "#f6edd3"], [1, "#d2c298"]); g.fillRect(x, y, w, h);
    g.fillStyle = "rgba(90,120,90,0.14)"; for (let i = -1; i < 8; i += 2) g.fillRect(x, y + h - 16 * (i + 1) - roll - 2, w, 16);
    g.fillStyle = "rgba(60,45,25,0.35)"; for (let i = 0; i < 9; i++) { const yy = y + ((i * 13 - roll + 130) % h); g.beginPath(); g.arc(x + 4, yy, 1.6, 0, TAU); g.arc(x + w - 4, yy, 1.6, 0, TAU); g.fill(); }
    if (wiring) {
      g.font = "600 13px 'IBM Plex Mono', monospace"; g.textBaseline = "alphabetic";
      const n = many ? 16 : this.rows;
      for (let k = 0; k < Math.min(n, 7); k++) {
        const row = many ? (Math.floor(this.time * 18) + 16 - k) % 16 : n - 1 - k, v = printed(wiring, row);
        if (v === null) continue;
        const yy = y + h - 7 - k * 16 - roll + (k === 0 && !many ? -busy * 3 : 0);
        g.fillStyle = "#6d5836"; g.textAlign = "left"; g.fillText(String(row + 1).padStart(2, " "), x + 12, yy); g.fillStyle = wiring.right ? "#1d2c4a" : "#a8321e"; g.textAlign = "right"; g.fillText(fmtNum(v, 1, getLang()), x + w - 12, yy);
      }
    }
    g.fillStyle = lin(g, 0, y, 0, y + 22, [0, "rgba(0,0,0,0.45)"], [1, "rgba(0,0,0,0)"]); g.fillRect(x, y, w, 22);
    g.restore();
    glow(g, u.x + u.w / 2, u.y + 130, 150, [255, 230, 180], this.warm * (0.1 + busy * 0.4));
  }
  private lastWiring: Wiring | null = null;

  private paintRun(g: G, dt: number) {
    const p = this.p, run = p.run;
    // cables follow their sockets
    for (const c of p.cables) { let r = this.ropes.get(c.to); if (!r) this.ropes.set(c.to, (r = new Rope(jackPoint(c.from), jackPoint(c.to)))); r.step(jackPoint(c.from), jackPoint(c.to), dt); }
    for (const k of [...this.ropes.keys()]) if (k && !p.cables.some((c) => c.to === k)) this.ropes.delete(k);
    if (this.hand && this.pointer) {
      const a = jackPoint(this.hand.from), snap = this.jackAt(this.pointer, 34), b = snap && snap !== this.hand.from ? jackPoint(snap) : this.pointer;
      let r = this.ropes.get(""); if (!r) this.ropes.set("", (r = new Rope(a, b)));
      r.step(a, b, dt);
    }
    for (const c of p.cables) this.ropes.get(c.to)!.draw(g, JACKS[c.from].kind);
    if (this.hand) this.ropes.get("")?.draw(g, JACKS[this.hand.from].kind);

    if (powered(p)) { const r = this.ropes.get("bus.in"); if (r) for (let k = 0; k < 4; k++) { const q = r.at((k / 4 + this.time * 0.5) % 1); this.pulse(g, q, AMBER, 1); } }
    const hops = this.hops(), blur = p.phase === "won" || (run && !run.wiring.fault && tablesDone(p) > 0);
    if (blur) for (const { cable } of hops) { const r = this.ropes.get(cable.to)!; for (let k = 0; k < 6; k++) this.pulse(g, r.at((k / 6 + this.time * 2.4) % 1), CYAN, 0.85); this.heat[unitOf(cable.to)] = 1; }
    else if (run) {
      this.lastWiring = run.wiring;
      const age = p.tick - run.startTick + (this.client.paused ? 0 : 0.5), row = run.wiring.loops ? PRINT_TICKS.findIndex((x) => age < x) : age < PRINT_TICKS[0] ? 0 : -1;
      if (row >= 0) {
        const from = row ? PRINT_TICKS[row - 1] : 0, span = PRINT_TICKS[row] - from, deep = Math.max(...hops.map((h) => h.depth), 0) + 1, f = Math.min(0.999, (age - from) / span) * deep, d = Math.floor(f);
        for (const { cable, depth } of hops) if (depth === d) {
          const q = this.ropes.get(cable.to)!.at(f - d), path = trail(p.cables, unitOf(cable.to));
          this.pulse(g, q, CYAN, 1.5);
          if (f - d > 0.8) this.heat[unitOf(cable.to)] = 1;
          if (path && cable.to !== "control.in" && span >= 8) plate(g, q.x, q.y - 34, fmtNum(valueAfter(path, row), 1, getLang()), "#4fd8ff");
        }
        const typed = run.wiring.prints ? row + (d > run.wiring.prints.length ? 1 : 0) : 0;
        if (typed > this.rows) { this.rows = typed; this.heat.print = 1; audio.play("typewriter"); }
      } else if (run.wiring.prints && this.rows === 0) { this.rows = 1; this.heat.print = 1; audio.play("typewriter"); }
      else if (run.wiring.loops && run.wiring.prints) this.rows = PRINT_TICKS.length;
    }
    // plugs lie on top of everything
    const ends = p.cables.flatMap((c) => [jackPoint(c.from), jackPoint(c.to)].map((q) => ({ q, kind: JACKS[c.from].kind })));
    if (this.hand && this.pointer) ends.push({ q: jackPoint(this.hand.from), kind: JACKS[this.hand.from].kind }, { q: this.pointer, kind: JACKS[this.hand.from].kind });
    for (const { q, kind } of ends) {
      g.fillStyle = "rgba(0,0,0,0.5)"; g.beginPath(); g.arc(q.x + 2, q.y + 4, 9, 0, TAU); g.fill();
      g.fillStyle = rad(g, q.x - 3, q.y - 4, 13, [0, "#6d6158"], [0.5, "#241d18"], [1, "#0a0806"]); g.beginPath(); g.arc(q.x, q.y, 8.6, 0, TAU); g.fill();
      g.strokeStyle = COLOR[kind].main; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, 5, 0, TAU); g.stroke(); g.fillStyle = "rgba(255,255,255,0.55)"; g.beginPath(); g.arc(q.x - 2.6, q.y - 3.4, 1.7, 0, TAU); g.fill();
    }
  }
  private pulse(g: G, q: Point, c: [number, number, number], k: number) { glow(g, q.x, q.y, 44 * k, c, 0.75); g.fillStyle = "#fff"; g.beginPath(); g.arc(q.x, q.y, 2.8 * k, 0, TAU); g.fill(); }

  /** The whole room came to look. */
  private paintPeople(g: G) {
    PEOPLE.forEach((id, i) => { const cheer = this.p.phase === "won" ? Math.abs(Math.sin(this.time * 6 + i)) * 7 : 0; drawPerson(g, id, { x: 330 + i * 98, y: 672 - cheer, writing: 0, sitting: false, lift: cheer / 40 }); });
  }

  private paintHints(g: G) {
    const jobs: [UnitId, string][] = [["mains", "mains"], ["bus", "bus"], ["control", "control"], ["table", "table"], ["mult", "mult"], ["acc", "acc"], ["print", "print"]];
    for (const [id, job] of jobs) { const u = UNITS[id]; plate(g, u.x + u.w / 2, u.y - 25, u.def ? modName(u.def) : t("pro.print"), this.warm > 0.5 || id === "mains" ? hexOf(PAL.amber) : "#8a7a5c", t("pro.job." + job)); }
    if (this.hand || !this.still) return;
    const h = prologueHint(this.p), pair: Partial<Record<typeof h, [JackId, JackId]>> = { power: ["mains.out", "bus.in"], loop: ["acc.out", "control.in"], "fault-one-row": ["acc.out", "control.in"], "fault-no-start": ["control.out", "table.in"] };
    const ask = h === "order" && !this.p.cables.some((c) => c.from === "control.out") ? (["control.out", "table.in"] as [JackId, JackId]) : pair[h];
    for (const j of ask ?? []) { const q = jackPoint(j); marker(g, q.x - 20, q.y - 20, 40, 40, this.time); }
  }
}
const hexOf = (n: number) => "#" + n.toString(16).padStart(6, "0");
