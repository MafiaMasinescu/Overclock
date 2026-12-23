import { audio } from "../audio/audio";
import { getLang, t } from "../i18n";
import { fmtNum } from "../sim/format";
import { assignPerson, crew, PEOPLE, pile, prologueHint, ROOM, secondsLeft, stationPace, STATIONS, type PersonId, type Station } from "../sim/prologue";
import { PAL } from "./paint";
import { bakeBench, bakeCalculator, bakeDesk, bakeTray, DESK_H, DESK_PAD, DESK_W, drawPerson, drawSheet } from "./office";
import { AMBER, brackets, drawHall, ease, glow, HALL_W, marker, nameplate, plate, Scene, WARM, type G, type Point } from "./scene";

const X: Record<Station, number> = { lookup: 154, multiply: 414, add: 674, check: 914 };
const TRAY: Record<Station, number> = { lookup: 40, multiply: 284, add: 544, check: 794 };
const OUT_X = 1026, LANE_Y = 262, DOOR: Point = { x: 1006, y: -8 };
/** Top edges of the desks of a station. */
const deskY = (at: Station) => (ROOM.seats[at] > 1 ? [104, 300] : [202]);
const BENCH = { x: 118, y: 590, w: 820 };
const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

interface Mover { x: number; y: number; a: number }
interface Body extends Mover { lift: number; write: number }

export class RoomScene extends Scene {
  private desks = Object.fromEntries(STATIONS.map((s) => [s, bakeDesk(s)])) as Record<Station, HTMLCanvasElement>;
  private tray = bakeTray();
  private bench = bakeBench(BENCH.w);
  private marchant = bakeCalculator();
  private bodies = new Map<PersonId, Body>();
  private seats: Record<Station, (PersonId | null)[]> = { lookup: [null, null], multiply: [null, null], add: [null], check: [null, null] };
  private sheets: Mover[] = [];
  private leaving: (Mover & { n: number; born: number })[] = [];
  private table = -1;
  private stages: number[] = [];
  private day = 1;
  private drag: { id: PersonId; from: Point; moved: boolean } | null = null;
  private picked: PersonId | null = null;
  private lamps: Record<string, number> = {};

  protected onEvent(kind: string, e: Record<string, string | number>) {
    if (kind !== "PRO_DELIVERED" && kind !== "PRO_RETURNED") return;
    this.popup(OUT_X - 40, LANE_Y - 40, "+$" + e.pay, kind === "PRO_DELIVERED" ? "#8dffb4" : "#ffb06a", 22);
    this.leaving = this.sheets.map((s, n) => ({ ...s, n, born: this.time + n * 0.05 }));
    audio.play("cash");
  }

  private seatPoint(at: Station, i: number): Point { return { x: X[at], y: deskY(at)[i] + DESK_H + 15 }; }
  private benchPoint(id: PersonId): Point { return { x: BENCH.x + 82 + PEOPLE.indexOf(id) * 164, y: BENCH.y + 14 }; }

  private syncSeats() {
    for (const at of STATIONS) {
      const here = crew(this.p, at), row = this.seats[at];
      row.forEach((id, i) => { if (id && !here.includes(id)) row[i] = null; });
      for (const id of here) if (!row.includes(id)) row[row.indexOf(null)] = id;
    }
  }

  /** Where the pointer would seat somebody. */
  private stationAt(q: Point): Station | null { return STATIONS.find((s) => Math.abs(q.x - X[s]) < 98 && q.y > 56 && q.y < 440) ?? null; }
  private personAt(q: Point): PersonId | null { return PEOPLE.find((id) => { const b = this.bodies.get(id); return b && Math.hypot(b.x - q.x, b.y - q.y) < 30; }) ?? null; }

  cursor() {
    if (this.drag?.moved) return "grabbing";
    if (this.pointer && this.personAt(this.pointer)) return "grab";
    return this.picked && this.pointer && this.stationAt(this.pointer) ? "pointer" : "default";
  }
  down(q: Point) {
    const id = this.personAt(q);
    if (id) { this.drag = { id, from: q, moved: false }; return; }
    const at = this.stationAt(q);
    if (this.picked && (at || q.y > 520)) this.send(this.picked, at);
    this.picked = null;
  }
  move(q: Point | null) {
    super.move(q);
    if (this.drag && q && Math.hypot(q.x - this.drag.from.x, q.y - this.drag.from.y) > 5) this.drag.moved = true;
  }
  up(q: Point) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (!d.moved) { this.picked = this.picked === d.id ? null : d.id; audio.play("click"); return; }
    this.picked = null;
    this.send(d.id, this.stationAt(q));
  }
  private send(id: PersonId, at: Station | null) { this.client.cmd(assignPerson(this.client.game, id, at), "place"); }

  protected paint(g: G, dt: number) {
    const p = this.p, time = this.time, playing = !this.client.paused && !this.client.ui.revealOpen;
    this.syncSeats();
    if (p.table !== this.table) { // new sheets come in through the door
      this.table = p.table;
      this.sheets = p.rows.map((_, i) => ({ x: DOOR.x, y: DOOR.y - i * 9, a: 0 }));
      this.stages = p.rows.map((r) => r.stage);
    }
    const left = secondsLeft(p), due = ROOM.tables[p.table].dueSec;
    const day = p.phase === "offer" ? 0.06 : left === null || due === null ? 1 : 0.12 + 0.8 * (left / due);
    this.day += (day - this.day) * Math.min(1, dt * 1.4);
    drawHall(g, time, this.day, this.reduced);
    this.paintLane(g);

    // furniture
    g.drawImage(this.bench, BENCH.x - 8, BENCH.y - 8, BENCH.w + 16, 46);
    const tray = (x: number) => g.drawImage(this.tray, x - 22, LANE_Y - 25, 44, 50);
    const open = STATIONS.filter((s) => s !== "check" || p.table > 0);
    open.forEach((s) => tray(TRAY[s])); tray(OUT_X);
    for (const s of open) deskY(s).forEach((y, i) => {
      const lit = this.seats[s][i] ? 1 : 0, key = s + i;
      this.lamps[key] = (this.lamps[key] ?? 0) + (lit - (this.lamps[key] ?? 0)) * Math.min(1, dt * 7);
      const on = this.lamps[key] * (1 - this.day * 0.45);
      glow(g, X[s], y + 52, 360, WARM, on * 0.46);
      g.drawImage(this.desks[s], X[s] - DESK_W / 2 - DESK_PAD, y - DESK_PAD, DESK_W + DESK_PAD * 2, DESK_H + DESK_PAD * 2);
      if (s === "multiply" && p.calculator) {
        const who = this.seats.multiply[i], w = who ? p.people[who]!.row !== null : false, run = w ? Math.sin(time * 7 + i) * 6 : 0;
        g.drawImage(this.marchant, X[s] + 32 - 4, y + 25 - 4, 46, 48);
        g.fillStyle = "rgba(0,0,0,0.45)"; g.fillRect(X[s] + 30 + run, y + 28, 42, 7.5); g.fillStyle = "#6a7370"; g.fillRect(X[s] + 30 + run, y + 26, 42, 7.5); g.fillStyle = "#141716"; g.fillRect(X[s] + 33 + run, y + 27.8, 36, 3.6);
        g.fillStyle = "#f2ead0"; g.font = "500 3.4px 'IBM Plex Mono', monospace"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(String(Math.floor((w ? time * 9000 : 48213) % 1e8)).padStart(9, "0"), X[s] + 35 + run, y + 29.8);
      }
      glow(g, X[s], y + 46, 240, WARM, on * 0.5); glow(g, X[s], y + 14, 60, [150, 255, 190], on * 0.4);
    });

    this.paintSheets(g, dt, open);
    this.paintPeople(g, dt, playing);
    this.paintTags(g, open);
    if (p.table === 0 && time < 4.4) { // where and when, once
      const k = Math.min(1, time / 0.8, (4.4 - time) / 0.9);
      g.globalAlpha = k * 0.72; g.fillStyle = "#050403"; g.fillRect(-60, 430, HALL_W + 120, 128); g.globalAlpha = k;
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#ffcf6a"; g.shadowColor = "#ffb000"; g.shadowBlur = 24; g.font = "700 54px 'Chakra Petch', sans-serif"; g.fillText("1 9 4 6", HALL_W / 2, 476); g.shadowBlur = 0;
      g.fillStyle = "#f1e4c8"; g.font = "500 15px 'IBM Plex Mono', monospace"; g.fillText(t("pro.place"), HALL_W / 2, 524); g.globalAlpha = 1;
    }
  }

  /** A worn yellow line on the floor, from the door to the out tray, in the order of the desks. */
  private paintLane(g: G) {
    g.strokeStyle = "rgba(226,170,40,0.2)"; g.lineWidth = 3; g.setLineDash([18, 7]); g.beginPath(); g.moveTo(TRAY.lookup, LANE_Y); g.lineTo(OUT_X, LANE_Y); g.stroke(); g.setLineDash([]);
    g.strokeStyle = "rgba(226,170,40,0.42)"; g.lineWidth = 3.4; g.lineCap = "round";
    for (const x of [320, 580, 830]) { g.beginPath(); g.moveTo(x - 5, LANE_Y - 7); g.lineTo(x + 2, LANE_Y); g.lineTo(x - 5, LANE_Y + 7); g.stroke(); }
  }

  private paintSheets(g: G, dt: number, open: Station[]) {
    const p = this.p, level: Record<string, number> = {}, target: (Mover & { desk: boolean })[] = [];
    const jitter = (i: number, k: number) => Math.sin(i * 12.9 + k * 78.2) * 0.5;
    // the next sheet to be taken lies on top
    for (let i = p.rows.length - 1; i >= 0; i--) {
      const r = p.rows[i];
      if (r.by) {
        const at = p.people[r.by]!.at!, y = deskY(at)[Math.max(0, this.seats[at].indexOf(r.by))];
        target[i] = { x: X[at] - 3, y: y + 50, a: -0.04 + jitter(i, 1) * 0.12, desk: true };
        continue;
      }
      const at = r.stage < 3 ? STATIONS[r.stage] : r.checked || !open.includes("check") ? "out" : "check", k = (level[at] = (level[at] ?? -1) + 1);
      target[i] = { x: (at === "out" ? OUT_X : TRAY[at]) + jitter(i, 2) * 6, y: LANE_Y - k * 2.6 + jitter(i, 3) * 3, a: jitter(i, 4) * 0.28, desk: false };
    }
    const flying: number[] = [], order = p.rows.map((_, i) => i).sort((a, b) => target[b].y - target[a].y || b - a);
    const draw = (i: number, big = 1) => { const s = this.sheets[i], r = p.rows[i]; drawSheet(g, s.x, s.y, s.a, String(i + 1), r.stage, r.checked ? "ok" : r.redone && r.stage < 3 ? "back" : "none", big); };
    if (p.phase === "room") for (const i of order) {
      const s = this.sheets[i], q = target[i], e = 1 - Math.exp(-dt * (this.client.speed > 1 ? 14 : 8));
      s.x += (q.x - s.x) * e; s.y += (q.y - s.y) * e; s.a += (q.a - s.a) * e;
      if (p.rows[i].stage !== this.stages[i]) { this.stages[i] = p.rows[i].stage; audio.play("typewriter"); }
      if (Math.hypot(q.x - s.x, q.y - s.y) > 26) flying.push(i); else draw(i, q.desk ? 1.3 : 1);
    }
    this.flying = () => {
      for (const i of flying) draw(i, 1.35);
      this.leaving = this.leaving.filter((s) => this.time - s.born < 0.7);
      for (const s of this.leaving) { const k = ease((this.time - s.born) / 0.7); g.globalAlpha = 1 - k * 0.6; drawSheet(g, s.x + (DOOR.x - s.x) * k, s.y + (DOOR.y - s.y) * k - Math.sin(k * Math.PI) * 30, s.a, String(s.n + 1), 3, "none", 1.2); g.globalAlpha = 1; }
    };
  }
  private flying = () => {};

  private paintPeople(g: G, dt: number, playing: boolean) {
    const p = this.p;
    const here = PEOPLE.filter((id) => p.people[id]);
    for (const id of here) {
      const who = p.people[id]!, home = who.at ? this.seatPoint(who.at, Math.max(0, this.seats[who.at].indexOf(id))) : this.benchPoint(id);
      let b = this.bodies.get(id);
      if (!b) this.bodies.set(id, (b = { ...(p.table > 0 ? { x: DOOR.x, y: 40 } : home), a: 0, lift: 0, write: 0 }));
      const held = this.drag?.id === id && this.drag.moved && this.pointer, q = held ? this.pointer! : home, e = 1 - Math.exp(-dt * (held ? 30 : 7));
      b.x += (q.x - b.x) * e; b.y += (q.y - b.y) * e;
      b.lift += ((held ? 1 : 0) - b.lift) * Math.min(1, dt * 14);
      const seated = !held && Math.hypot(home.x - b.x, home.y - b.y) < 14;
      if (seated && who.row !== null && playing) b.write += dt * (1.1 + this.client.speed * 0.4) * (0.8 + 0.4 * (id === "walt" ? 1 : 0));
      else if (who.row === null) b.write = 0;
      const pose = { x: b.x, y: b.y + (seated ? 0 : Math.abs(Math.sin(this.time * 9)) * -3), writing: seated ? b.write : 0, sitting: seated, lift: b.lift };
      if (!held) drawPerson(g, id, pose); else this.top = () => drawPerson(g, id, pose);
    }
    this.flying();
    // names, with the trait of whoever is waiting, pointed at or in hand
    for (const id of here) {
      const b = this.bodies.get(id)!, hot = this.picked === id || this.drag?.id === id || (this.pointer && this.personAt(this.pointer) === id), idle = !p.people[id]!.at;
      const name = id[0].toUpperCase() + id.slice(1), y = b.y + 24 + b.lift * 6;
      if (idle || hot) nameplate(g, b.x, y + 3, name, t("pro.p." + id), hot ? hex(PAL.amber) : hex(PAL.brassHi));
      else { g.font = "600 10.5px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "rgba(0,0,0,0.6)"; g.fillText(name, b.x + 0.7, y + 7.7); g.fillStyle = "#e9d8b0"; g.fillText(name, b.x, y + 7); }
      if (this.picked === id) brackets(g, b.x - 27, b.y - 24, 54, 50, hex(PAL.amber), 0.7 + 0.3 * Math.sin(this.time * 5));
    }
    this.top(); this.top = () => {};
  }
  private top = () => {};

  private paintTags(g: G, open: Station[]) {
    const p = this.p, carried = this.drag?.moved ? this.drag.id : this.picked, over = carried && this.pointer ? this.stationAt(this.pointer) : null;
    const paces = open.map((s) => stationPace(p, s) ?? 0), worst = Math.max(...paces);
    if (p.phase === "offer") return;
    open.forEach((s, k) => {
      const n = pile(p, s), slow = p.table > 0 && n >= 3 && paces[k] === worst && s !== "lookup", y = deskY(s)[0] - 42;
      plate(g, X[s], y, t("pro.st." + s), slow ? hex(PAL.orange) : paces[k] ? hex(PAL.amber) : "#8a7a5c", paces[k] ? t("pro.pace", { s: fmtNum(paces[k], 1, getLang()) }) : t("pro.empty"));
      if (n >= 3) { // how high the pile is
        const x = TRAY[s], py = LANE_Y - 26 - n * 2.6;
        g.fillStyle = slow ? hex(PAL.orange) : "#17110a"; g.strokeStyle = slow ? "#ffd0a0" : "rgba(201,160,90,0.8)"; g.lineWidth = 1; g.beginPath(); g.roundRect(x - 11, py - 9, 22, 16, 8); g.fill(); g.stroke();
        g.fillStyle = slow ? "#1a0c02" : "#f1e4c8"; g.font = "700 11px 'Chakra Petch', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), x, py - 0.5);
        if (slow) glow(g, x, LANE_Y - n, 130, AMBER, 0.22 + 0.12 * Math.sin(this.time * 5));
      }
      if (!carried) return;
      const free = this.seats[s].some((x, i) => x === null && i < ROOM.seats[s]) || crew(p, s).includes(carried);
      deskY(s).forEach((dy, i) => { if (this.seats[s][i] === null || over === s) brackets(g, X[s] - 80, dy - 5, 160, DESK_H + 48, free ? hex(over === s ? PAL.green : PAL.amberSoft) : hex(PAL.red), over === s ? 1 : 0.45); });
    });
    if (!carried) for (const s of this.asked(open)) {
      const i = this.seats[s].indexOf(null), y = deskY(s)[Math.max(0, i)];
      marker(g, X[s] - 82, y - 7, 164, DESK_H + 48, this.time);
      break;
    }
  }

  /** Desks the memo is asking somebody to sit at. */
  private asked(open: Station[]): Station[] {
    const h = prologueHint(this.p);
    if (h === "assign") return open.filter((s) => s !== "check" && !crew(this.p, s).length);
    if (h === "pile" && crew(this.p, "multiply").length < 2) return ["multiply"];
    if (h === "slip" || h === "unchecked") return ["check"];
    return [];
  }
}
