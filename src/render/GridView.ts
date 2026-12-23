import { Application, CanvasSource, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import type { GameClient } from "../app/client";
import { getLang, modName, t } from "../i18n";
import { MODULE_MAP } from "../sim/content";
import { fmtCash, fmtFlops } from "../sim/format";
import { catchMoth } from "../sim/incidents";
import { coolingTiles, DIRS, facing, findRoute, footprint, moduleTiles, placementIssue, READERS_PER_CHANNEL, socketTiles, sortedModules, SHAKE_REACH } from "../sim/layout";
import type { GridPoint, Layout, ModuleInstance, Rotation } from "../sim/types";
import { readerState } from "../sim/feed";
import { shareOn, stepPart, STEP_TICKS, syncOf, type StepPart, type SyncInfo } from "../sim/sync";
import { circuitOn, coherenceOf } from "../sim/quantum";
import { zoneLabel } from "../sim/traffic";
import { bakeModule, bakeRotor, LOOK_OF } from "./art";
import { heatRgb, heatZone, heatZones, ZONE_COLORS } from "./heat";
import type { ArtAnchors } from "./look";
import { BAKE, PAD, PAL, TILE } from "./paint";
import { drawMotion, moves, type Pen } from "./mechanism";
import { bakeBlueprint, EDGE, ROOM_SCALE, WALL } from "./room";
import { ROOMS, type RoomLook } from "./rooms";

export const TS = TILE;
const SHOT_SEC = 1.7; // one run on a quantum chip, as the eye sees it
export const CLUSTER_COLORS = [0x4fd8ff, 0xff6ad5, 0xa6ff4f, 0xffb000, 0x9d8cff, 0x4fffc8];

interface ModVis {
  key: string;
  root: Container;
  body: Sprite;
  dyn: Graphics | null;
  lits: Sprite[];
  lamps: Sprite[];
  rotors: Sprite[];
  art: ArtAnchors;
  seed: number;
  turn: number; awake: number; // angle of its reels, platter or drum
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number; kind: "air" | "ember" | "smoke" | "spark" | "dust"; }
interface Popup { text: Text; x: number; y: number; born: number; }
/** A cluster on the floor: its outline, and the free spot where its tag covers neither machines nor cables. */
interface Group { id: string; label: string; color: number; mods: string[]; edges: [number, number, number, number][]; tag: { x: number; y: number } }

/** What the view needs from its owner. The game itself, or a small stand-in for the wiki's examples. */
export type ViewSource = Pick<GameClient, "state" | "game" | "ui" | "settings" | "paused" | "speed" | "eventHooks" | "cmd" | "select" | "setTool" | "notify">;

function texture(canvas: HTMLCanvasElement, mips = true): Texture {
  return new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: mips, scaleMode: "linear" }) });
}

function makeGlowTexture(size = 128): Texture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,0.5)");
  grd.addColorStop(0.55, "rgba(255,255,255,0.13)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return texture(c, false);
}

/** Heat map pixels per tile. */
const HEAT_RES = 8;
const MAX_ZOOM = 2.8; // times the size that fits the screen

export class GridView {
  app = new Application();
  private client: ViewSource;
  private example: boolean;
  private active = true;
  private groups: Group[] = [];
  private joinHint: { lines: string[]; x: number; y: number; left: number } | null = null;
  private el!: HTMLElement;
  private world = new Container();
  private room!: Sprite;
  private look!: RoomLook;
  private blueprint!: Sprite;
  private shade = new Graphics();
  private shafts: Sprite[] = [];
  private pools = new Container();
  private poolSprites: Sprite[] = [];
  private heatSprite!: Sprite;
  private heatCanvas = document.createElement("canvas");
  private heatTex!: Texture;
  private heatG = new Graphics();
  private heatTexts: Text[] = [];
  private zoneTexts: Text[] = [];
  private heatMix = 0;
  private routesG = new Graphics();
  private linksG = new Graphics();
  private pulsesG = new Graphics();
  private modules = new Container();
  private fxG = new Graphics();
  private particlesG = new Graphics();
  private overlayG = new Graphics();
  private mothG = new Graphics();
  private labels = new Container();
  private popupLayer = new Container();
  private popups: Popup[] = [];
  private ghost = new Container();
  private ghostKey = "";
  private tooltip = new Container();
  private tooltipBg = new Graphics();
  private tooltipText!: Text;
  private bugText!: Text;
  private vis = new Map<string, ModVis>();
  private glowTex!: Texture;
  private shotAt = 0; // the same for a run on a quantum chip
  private stepAt = 0; // where the current training step is, 0..1
  private training: SyncInfo[] = [];
  private rotorTex!: Texture;
  private bodyTex = new Map<string, { body: Texture; lit: Texture[] }>();
  private particles: Particle[] = [];
  private routesKey = "";
  private time = 0;
  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private cam = { z: 1, x: 0, y: 0 }; // where the camera is heading
  private lastSize = { w: 0, h: 0 };
  private designMix = 0;
  private hover: GridPoint | null = null;
  private hoverModule: string | null = null;
  private drag: { kind: "area" | "move"; sx: number; sy: number; px: number; py: number; moved: boolean; moduleId?: string; offX?: number; offY?: number } | null = null;
  private areaRect: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private moveGhost: { id: string; x: number; y: number } | null = null;
  private previewPath: GridPoint[] | null = null;
  private previewKey = "";
  private ready = false;
  private destroyed = false;
  private badgeTexts: Text[] = [];
  private lastHeatUpdate = 0;
  private applyFlash = new Map<string, number>();
  private known = new Set<string>();
  private mothPos = { x: 0, y: 0, visible: false };
  private abort = new AbortController();
  private hook = (e: { kind: string; params?: Record<string, string | number> }) => this.onEvent(e.kind, e.params ?? {});

  /** `example`: a wiki picture. It takes no input and its tag shows what the contract receives. */
  constructor(client: ViewSource, example = false) {
    this.client = client;
    this.example = example;
    client.eventHooks.add(this.hook);
  }

  async mount(el: HTMLElement) {
    this.el = el;
    await Promise.race([Promise.all([document.fonts.load("700 12px 'Chakra Petch'"), document.fonts.load("500 12px 'IBM Plex Mono'")]), new Promise((r) => setTimeout(r, 1500))]);
    await this.app.init({ resizeTo: el, backgroundAlpha: 0, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true, preference: "webgl" });
    if (this.destroyed) { this.app.destroy({ removeView: true }); return; }
    el.appendChild(this.app.canvas);
    this.app.canvas.style.display = "block";
    this.glowTex = makeGlowTexture();
    this.rotorTex = texture(bakeRotor());
    const st = this.client.state, W = st.facility.width, H = st.facility.height;
    const floor = (c: HTMLCanvasElement) => { const s = new Sprite(texture(c)); s.scale.set(1 / ROOM_SCALE); s.position.set(-EDGE, -WALL); return s; };
    const look = (this.look = ROOMS[st.campaign.era] ?? ROOMS.tube);
    this.room = floor(look.bake(W, H, TS));
    this.blueprint = floor(bakeBlueprint(W, H, TS, st.companyName, st.museum.length));
    this.blueprint.alpha = 0;
    this.shade.rect(-EDGE, -WALL, W * TS + EDGE * 2, H * TS + WALL + EDGE).fill(0x02040a);
    const shaftTex = texture(look.beam(), false);
    const shaftLayer = new Container();
    for (const x of look.beams.filter((v) => v < W - 2)) {
      const s = new Sprite(shaftTex);
      s.position.set(x * TS + look.size.dx, look.size.y); s.width = look.size.w; s.height = Math.min(look.size.h, H * TS); s.blendMode = "add";
      shaftLayer.addChild(s); this.shafts.push(s);
    }
    this.heatCanvas.width = W * HEAT_RES;
    this.heatCanvas.height = H * HEAT_RES;
    this.heatTex = texture(this.heatCanvas, false);
    this.heatSprite = new Sprite(this.heatTex);
    this.heatSprite.width = W * TS;
    this.heatSprite.height = H * TS;
    this.pulsesG.blendMode = "add";
    this.particlesG.blendMode = "add";
    this.world.addChild(this.room, this.shade, shaftLayer, this.pools, this.blueprint, this.routesG, this.pulsesG, this.modules, this.linksG, this.particlesG, this.fxG, this.heatSprite, this.heatG, this.ghost, this.overlayG, this.mothG, this.labels, this.popupLayer, this.tooltip);
    this.app.stage.addChild(this.world);
    this.tooltipText = new Text({ text: "", resolution: 3, style: { fontFamily: "IBM Plex Mono, monospace", fontSize: 11, fill: 0xffe2a8, lineHeight: 15 } });
    this.tooltip.addChild(this.tooltipBg, this.tooltipText);
    this.tooltipText.position.set(8, 6);
    this.tooltip.visible = false;
    this.bugText = new Text({ text: "", resolution: 3, style: { fontFamily: "Chakra Petch, sans-serif", fontSize: 12, fill: 0xff8a7a, fontWeight: "700", letterSpacing: 1, stroke: { color: 0x120604, width: 4 } } });
    this.labels.addChild(this.bugText);
    for (const id of Object.keys(st.facility.live.modules)) this.known.add(id);
    this.fit(true);
    if (!this.example) this.bindInput();
    new ResizeObserver(() => { if (!this.destroyed) this.onResize(); }).observe(el);
    this.app.ticker.add((tk) => this.frame(tk.deltaMS));
    this.ready = true;
    if (!this.active) this.app.ticker.stop();
  }

  /** Stops drawing while a page covers the hall. The first frame after that is drawn at once, so nothing stale shows. */
  setActive(on: boolean) {
    if (this.active === on) return;
    this.active = on;
    if (!this.ready || this.destroyed) return;
    if (!on) { this.app.ticker.stop(); return; }
    this.particles = [];
    this.onResize();
    this.frame(16);
    this.app.render();
    this.app.ticker.start();
  }

  destroy() {
    this.destroyed = true;
    this.abort.abort();
    this.client.eventHooks.delete(this.hook);
    // only what belongs to this hall: `true` would also empty the pools that the hall in the wiki still draws from
    if (this.ready) this.app.destroy({ removeView: true }, { children: true });
  }

  private onEvent(kind: string, p: Record<string, string | number>) {
    if (!this.ready) return;
    const lang = getLang();
    const live = this.client.state.facility.live.modules;
    if (kind === "TUBE_BLOWN" || kind === "MODULE_SHUTDOWN") { this.burst(String(p.id), "spark"); this.burst(String(p.id), "spark"); }
    if (kind === "MOTH_LANDED") this.burst(String(p.id), "dust");
    if (kind === "DESIGN_APPLIED") for (const id of Object.keys(live)) if (!this.known.has(id)) { this.known.add(id); this.applyFlash.set(id, this.time); }
    if (!this.active) return;
    const at = this.anchor();
    if (kind === "TASK_COMPLETED") { this.popup(at.x, at.y - 18, "+" + fmtCash(Number(p.payout), lang), 0x8dffb4, 20); if (Number(p.rd) > 0) this.popup(at.x + 8, at.y + 8, `+${p.rd} RD`, 0xc79bff, 15); }
    if (kind === "SERVICE_WINDOW" && Number(p.pay) > 0) this.popup(at.x, at.y, "+" + fmtCash(Number(p.pay), lang), 0x8dffb4, 14);
    if (kind === "DIRECTIVE_DONE") this.popup(at.x, at.y - 6, "+" + fmtCash(Number(p.pay), lang), 0xffd27a, 18);
    if (kind === "MOTH_CAUGHT") this.popup(this.mothPos.x, this.mothPos.y - 8, `+${p.rd} RD`, 0xc79bff, 16);
  }

  /** Where money and research pop out of: the first working cluster's control unit. */
  private anchor(): { x: number; y: number } {
    const f = this.client.state.facility;
    const c = f.clusters.find((k) => k.valid) ?? f.clusters[0];
    const m = c && f.live.modules[c.id];
    return m ? { x: (m.x + 0.5) * TS, y: m.y * TS - 26 } : { x: (f.width * TS) / 2, y: 120 };
  }

  private popup(x: number, y: number, text: string, color: number, size: number) {
    const tx = new Text({ text, resolution: 3, style: { fontFamily: "Chakra Petch, sans-serif", fontSize: size, fontWeight: "700", fill: color, stroke: { color: 0x0a0604, width: 5 } } });
    tx.anchor.set(0.5);
    // simultaneous rewards stack upwards instead of printing over each other
    for (const p of this.popups) if (this.time - p.born < 0.9 && Math.abs(p.x - x) < 90 && Math.abs(p.y - y) < size + 6) y = p.y - size - 8;
    this.popupLayer.addChild(tx);
    this.popups.push({ text: tx, x, y, born: this.time });
  }

  // ---------- camera ----------

  /** The hall always fills the view. Zooming in is the only camera move, so the grid cannot get lost. */
  private get fitZoom() { return this.fitFor(this.el.clientWidth || 1, this.el.clientHeight || 1); }
  private fitFor(w: number, h: number) {
    const f = this.client.state.facility;
    return Math.min(w / (f.width * TS + EDGE * 2), h / (f.height * TS + WALL + EDGE));
  }
  /** Read by the interface on every refresh, so it uses the last known size: measuring would force a page layout. */
  get zoomed() { return this.cam.z > this.oldFit * 1.02; }

  /** Shows the whole hall. */
  fit(instant = false) {
    this.cam.z = this.fitZoom;
    this.clampCam();
    this.lastSize = { w: this.el.clientWidth, h: this.el.clientHeight };
    if (instant) this.snap();
  }

  private snap() { this.zoom = this.cam.z; this.panX = this.cam.x; this.panY = this.cam.y; }

  private onResize() {
    const w = this.el.clientWidth, h = this.el.clientHeight, old = this.lastSize;
    if (!w || !h || (Math.abs(w - old.w) < 2 && Math.abs(h - old.h) < 2)) return;
    this.app.resize();
    const was = this.cam.z, whole = was <= this.oldFit * 1.02;
    if (whole) { this.fit(true); return; }
    // keep the same magnification and whatever was centred in the centre
    const wx = (old.w / 2 - this.cam.x) / was, wy = (old.h / 2 - this.cam.y) / was;
    this.cam.z = Math.max(this.fitZoom, was);
    this.cam.x = w / 2 - wx * this.cam.z; this.cam.y = h / 2 - wy * this.cam.z;
    this.lastSize = { w, h };
    this.clampCam();
    this.snap();
  }
  private get oldFit() { return this.fitFor(this.lastSize.w, this.lastSize.h); }

  private clampCam() {
    const f = this.client.state.facility, z = this.cam.z, w = this.el.clientWidth, h = this.el.clientHeight;
    const axis = (view: number, lo: number, hi: number, v: number) => {
      const a = view - hi * z, b = -lo * z; // range that keeps the hall on screen
      return a > b - 0.5 ? (a + b) / 2 : Math.max(a, Math.min(b, v));
    };
    this.cam.x = axis(w, -EDGE, f.width * TS + EDGE, this.cam.x);
    this.cam.y = axis(h, -WALL, f.height * TS + EDGE, this.cam.y);
  }

  private moveCamera(dt: number) {
    const e = 1 - Math.exp(-dt * 14);
    this.zoom += (this.cam.z - this.zoom) * e;
    this.panX += (this.cam.x - this.panX) * e;
    this.panY += (this.cam.y - this.panY) * e;
    this.world.scale.set(this.zoom);
    this.world.position.set(this.panX, this.panY);
  }

  /** Debug helper: page coordinates of a tile centre. */
  tileToPage(gx: number, gy: number) {
    const r = this.app.canvas.getBoundingClientRect();
    return { x: r.left + this.panX + (gx + 0.5) * TS * this.zoom, y: r.top + this.panY + (gy + 0.5) * TS * this.zoom };
  }

  /** Page rectangle around placed modules, given as ids joined by "+". */
  moduleRect(ids: string): { left: number; top: number; right: number; bottom: number } | null {
    const l = this.layout().modules, tiles = this.ready ? ids.split("+").flatMap((id) => (l[id] ? moduleTiles(l[id]) : [])) : [];
    if (!tiles.length) return null;
    const r = this.app.canvas.getBoundingClientRect(), xs = tiles.map((q) => q.x), ys = tiles.map((q) => q.y);
    const X = (gx: number) => r.left + this.panX + gx * TS * this.zoom, Y = (gy: number) => r.top + this.panY + gy * TS * this.zoom;
    return { left: X(Math.min(...xs)), top: Y(Math.min(...ys)), right: X(Math.max(...xs) + 1), bottom: Y(Math.max(...ys) + 1) };
  }

  private screenToGrid(sx: number, sy: number): { gx: number; gy: number; wx: number; wy: number } {
    const wx = (sx - this.panX) / this.zoom, wy = (sy - this.panY) / this.zoom;
    return { gx: Math.floor(wx / TS), gy: Math.floor(wy / TS), wx, wy };
  }

  // ---------- input ----------

  private bindInput() {
    const cv = this.app.canvas, signal = this.abort.signal;
    cv.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    cv.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      const wx = (sx - this.cam.x) / this.cam.z, wy = (sy - this.cam.y) / this.cam.z;
      const lo = this.fitZoom;
      this.cam.z = Math.max(lo, Math.min(lo * MAX_ZOOM, this.cam.z * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0014)));
      this.cam.x = sx - wx * this.cam.z;
      this.cam.y = sy - wy * this.cam.z;
      this.clampCam();
    }, { passive: false, signal });
    cv.addEventListener("pointerdown", (e) => this.onDown(e), { signal });
    window.addEventListener("pointermove", (e) => this.onMove(e), { signal });
    window.addEventListener("pointerup", () => this.onUp(), { signal });
    cv.addEventListener("pointerleave", () => { this.hover = null; this.hoverModule = null; }, { signal });
    cv.addEventListener("dblclick", (e) => {
      const r = cv.getBoundingClientRect();
      const p = this.screenToGrid(e.clientX - r.left, e.clientY - r.top);
      const id = this.moduleAt(p.gx, p.gy, this.client.state.facility.live);
      const cl = id ? this.client.state.facility.runtime[id]?.clusterId : null;
      if (cl) this.client.select({ kind: "cluster", id: cl });
    }, { signal });
  }

  private layout(): Layout {
    const s = this.client.state;
    return s.design ? s.design.draft : s.facility.live;
  }

  private moduleAt(gx: number, gy: number, l: Layout = this.layout()): string | null {
    for (const m of Object.values(l.modules)) {
      const f = footprint(MODULE_MAP[m.defId], m.rot);
      if (gx >= m.x && gx < m.x + f.w && gy >= m.y && gy < m.y + f.h) return m.id;
    }
    return null;
  }

  private routeAt(gx: number, gy: number): string | null {
    for (const r of this.layout().routes) if (r.path.some((p, i) => i > 0 && i < r.path.length - 1 && p.x === gx && p.y === gy)) return r.id;
    return null;
  }

  private onDown(e: PointerEvent) {
    const cv = this.app.canvas;
    const r = cv.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const p = this.screenToGrid(sx, sy);
    const c = this.client, ui = c.ui, s = c.state;
    if (e.button === 1) { e.preventDefault(); return; } // no autoscroll
    if (e.button === 2) { if (ui.tool !== "select" || ui.cableFrom) c.setTool("select"); return; }
    if (e.button !== 0) return;
    if (this.mothPos.visible && Math.hypot(p.wx - this.mothPos.x, p.wy - this.mothPos.y) < 26) { c.cmd(catchMoth(c.game)); return; }
    const id = this.moduleAt(p.gx, p.gy);
    switch (ui.tool) {
      case "place": {
        if (!ui.placeDef) return;
        const placed = c.game.placeModule(ui.placeDef, p.gx, p.gy, ui.rot, ui.placeInv);
        if (c.cmd(placed, "place") && placed.ok) {
          this.burstAt((p.gx + 0.5) * TS, (p.gy + 0.5) * TS, "dust");
          // the new part stays selected, so Q and E can still turn it
          if (ui.placeInv || !e.shiftKey) { c.setTool("select"); c.select({ kind: "module", id: placed.id! }); }
        }
        return;
      }
      case "stamp": {
        if (!ui.stampBp) return;
        const ok = c.cmd(c.game.instantiateBlueprint(ui.stampBp, p.gx, p.gy), "apply");
        if (ok && !e.shiftKey) c.setTool("select");
        return;
      }
      case "power": case "data": {
        if (!id) { ui.cableFrom = null; c.notify(); return; }
        if (!ui.cableFrom) { ui.cableFrom = id; c.notify(); return; }
        if (ui.cableFrom === id) { ui.cableFrom = null; c.notify(); return; }
        const ok = c.cmd(c.game.connect(ui.tool, ui.cableFrom, id), "relay");
        if (ok) ui.cableFrom = e.shiftKey ? id : null;
        c.notify();
        return;
      }
      case "delete": {
        if (id) { c.cmd(c.game.removeModule(id), "remove"); return; }
        const rid = this.routeAt(p.gx, p.gy);
        if (rid) c.cmd(c.game.disconnect(rid), "remove");
        return;
      }
      case "select": {
        if (id) {
          c.select({ kind: "module", id });
          if (s.design) {
            const m = s.design.draft.modules[id];
            this.drag = { kind: "move", sx, sy, px: 0, py: 0, moved: false, moduleId: id, offX: p.gx - m.x, offY: p.gy - m.y };
          }
        } else if (s.design) this.drag = { kind: "area", sx, sy, px: p.gx, py: p.gy, moved: false };
        else c.select(null);
      }
    }
  }

  private onMove(e: PointerEvent) {
    if (!this.ready) return;
    const r = this.app.canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const p = this.screenToGrid(sx, sy);
    const st = this.client.state;
    const inside = sx >= 0 && sy >= 0 && sx <= r.width && sy <= r.height;
    this.hover = inside && p.gx >= 0 && p.gy >= 0 && p.gx < st.facility.width && p.gy < st.facility.height ? { x: p.gx, y: p.gy } : null;
    this.hoverModule = this.hover ? this.moduleAt(p.gx, p.gy) : null;
    const overMoth = this.mothPos.visible && Math.hypot(p.wx - this.mothPos.x, p.wy - this.mothPos.y) < 26;
    this.app.canvas.style.cursor = overMoth || this.hoverModule ? "pointer" : this.client.ui.tool === "place" || this.client.ui.tool === "stamp" ? "copy" : "default";
    const d = this.drag;
    if (!d) return;
    if (Math.abs(sx - d.sx) + Math.abs(sy - d.sy) > 4) d.moved = true;
    if (d.kind === "area" && d.moved) this.areaRect = { x0: Math.min(d.px, p.gx), y0: Math.min(d.py, p.gy), x1: Math.max(d.px, p.gx), y1: Math.max(d.py, p.gy) };
    else if (d.kind === "move" && d.moved && d.moduleId) this.moveGhost = { id: d.moduleId, x: p.gx - (d.offX ?? 0), y: p.gy - (d.offY ?? 0) };
  }

  private onUp() {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    const c = this.client;
    if (d.kind === "area") {
      if (this.areaRect) {
        const a = this.areaRect;
        const ids = Object.values(this.layout().modules).filter((m) => moduleTiles(m).some((t) => t.x >= a.x0 && t.x <= a.x1 && t.y >= a.y0 && t.y <= a.y1)).map((m) => m.id);
        c.ui.areaSel = ids;
        c.notify();
      } else if (!d.moved) {
        c.ui.areaSel = [];
        c.select(null);
      }
      this.areaRect = null;
    } else if (d.kind === "move") {
      if (d.moved && this.moveGhost) c.cmd(c.game.moveModule(this.moveGhost.id, this.moveGhost.x, this.moveGhost.y), "place");
      this.moveGhost = null;
    }
  }

  // ---------- module visuals ----------

  private textures(defId: string) {
    let tx = this.bodyTex.get(defId);
    if (!tx) { const b = bakeModule(defId); tx = { body: texture(b.body), lit: b.lit.map((c) => texture(c)) }; this.bodyTex.set(defId, tx); }
    return tx;
  }

  /** Cabinet sprite inside a container rotated to the module's footprint. */
  private cabinet(defId: string, rot: Rotation): { root: Container; inner: Container; body: Sprite } {
    const def = MODULE_MAP[defId], W = def.w * TS, H = def.h * TS;
    const root = new Container(), inner = new Container();
    const body = new Sprite(this.textures(defId).body);
    body.scale.set(1 / BAKE); body.position.set(-PAD, -PAD);
    inner.addChild(body);
    inner.angle = rot;
    if (rot === 90) inner.position.set(H, 0);
    else if (rot === 180) inner.position.set(W, H);
    else if (rot === 270) inner.position.set(0, W);
    root.addChild(inner);
    return { root, inner, body };
  }

  private buildVis(m: ModuleInstance): ModVis {
    const art = bakeModule(m.defId).anchors;
    const { root, inner, body } = this.cabinet(m.defId, m.rot);
    const rotors = art.fans.map((f) => { const s = new Sprite(this.rotorTex); s.anchor.set(0.5); s.width = s.height = f.r * 2; s.position.set(f.x, f.y); inner.addChild(s); return s; });
    const dyn = art.dials.length || art.crt || art.mercury.length || art.cards || moves(art) ? new Graphics() : null;
    if (dyn) inner.addChild(dyn);
    const lits = this.textures(m.defId).lit.map((tx) => { const s = new Sprite(tx); s.scale.set(1 / BAKE); s.position.set(-PAD, -PAD); s.blendMode = "add"; inner.addChild(s); return s; });
    const lamps = art.lamps.map((l) => { const s = new Sprite(this.glowTex); s.anchor.set(0.5); s.width = s.height = 9; s.position.set(l.x, l.y); s.blendMode = "add"; inner.addChild(s); return s; });
    root.position.set(m.x * TS, m.y * TS);
    return { key: "", root, body, dyn, lits, lamps, rotors, art, seed: (parseInt(m.id.slice(-4), 10) || 1) * 7.31, turn: 0, awake: 1 };
  }

  private syncModules(l: Layout) {
    const seen = new Set<string>();
    for (const m of sortedModules(l)) {
      const key = `${m.defId}|${m.x}|${m.y}|${m.rot}`;
      seen.add(m.id);
      let v = this.vis.get(m.id);
      if (v && v.key !== key) { v.root.destroy({ children: true }); this.vis.delete(m.id); v = undefined; }
      if (!v) {
        v = this.buildVis(m);
        v.key = key;
        this.vis.set(m.id, v);
        this.modules.addChild(v.root);
      }
    }
    for (const [id, v] of this.vis) if (!seen.has(id)) { v.root.destroy({ children: true }); this.vis.delete(id); }
  }

  // ---------- frame ----------

  private frame(dtMs: number) {
    if (!this.ready || this.destroyed) return;
    const dt = Math.min(0.1, dtMs / 1000);
    this.time += dt;
    this.moveCamera(dt);
    const c = this.client, s = c.state, ui = c.ui;
    const reduced = c.settings.reducedEffects;
    const design = !!s.design;
    const l = this.layout();
    this.syncModules(l);
    const live = s.facility.live;
    const speed = c.paused ? 0 : c.speed;
    const simDt = dt * speed;
    const steps = this.trainingSteps(simDt), shots = this.shots(simDt);

    // the hall dissolves into a cyanotype sheet while designing
    this.designMix += ((design ? 1 : 0) - this.designMix) * (reduced ? 1 : 1 - Math.exp(-dt * 9));
    this.blueprint.alpha = this.designMix;
    this.blueprint.visible = this.designMix > 0.01;
    // daylight drifts across the back windows
    const day = 0.5 + 0.5 * Math.sin(s.tick / 640);
    this.shade.alpha = this.look.dark(day);
    this.shafts.forEach((sh, i) => { const b = this.look.light(day, this.time, i, reduced); sh.alpha = b.alpha * (1 - this.heatMix); sh.tint = b.tint; sh.x = this.look.beams[i] * TS + this.look.size.dx + b.x; });

    const now = performance.now();
    this.heatMix += ((ui.heatmap ? 1 : 0) - this.heatMix) * (reduced ? 1 : 1 - Math.exp(-dt * 10));
    const heatOn = this.heatMix > 0.01;
    if (heatOn && now - this.lastHeatUpdate > (reduced ? 500 : 200)) { this.lastHeatUpdate = now; this.updateHeat(); }
    if (!heatOn) this.lastHeatUpdate = 0;
    this.heatSprite.visible = this.heatG.visible = heatOn;
    this.heatSprite.alpha = (this.example ? 0.5 : 0.7) * this.heatMix;
    this.heatG.alpha = this.heatMix;

    const rkey = (design ? "d" + s.design!.revision : "l" + s.facility.liveRevision) + "|" + l.routes.map((r) => r.id).join(",") + "|" + Object.keys(l.modules).length + s.seed;
    if (rkey !== this.routesKey) { this.routesKey = rkey; this.drawRoutes(l); this.regroup(l); }

    // light thrown on the floor by running machines
    let pi = 0;
    const pool = (x: number, y: number, size: number, color: number, alpha: number) => {
      let sp = this.poolSprites[pi];
      if (!sp) { sp = new Sprite(this.glowTex); sp.anchor.set(0.5); sp.blendMode = "add"; this.pools.addChild(sp); this.poolSprites.push(sp); }
      sp.visible = true; sp.position.set(x, y); sp.width = sp.height = size; sp.tint = color; sp.alpha = alpha;
      pi++;
    };

    this.fxG.clear();
    for (const m of Object.values(l.modules)) {
      const v = this.vis.get(m.id);
      if (!v) continue;
      const def = MODULE_MAP[m.defId], look = LOOK_OF[m.defId];
      const lm = live.modules[m.id];
      const rt = lm ? s.facility.runtime[m.id] : undefined;
      const status = lm?.status ?? "offline";
      const isNew = design && !lm;
      const f = footprint(def, m.rot);
      const W = f.w * TS, H = f.h * TS, X = m.x * TS, Y = m.y * TS, cx = X + W / 2, cy = Y + H / 2;
      const powered = status === "online" || status === "starting";
      const busy = !!rt?.busy && status === "online";
      const warm = status === "online" ? 1 : status === "starting" ? Math.pow(1 - lm!.startup / def.startupTicks, 1.6) : 0;
      const tempC = rt?.tempC ?? 22;
      const strain = rt?.clusterId ? s.strain[rt.clusterId] ?? 0 : 0;
      const flick = status === "brownout" ? (Math.random() < 0.4 ? 0.2 : 1) : status === "starting" ? 0.75 + Math.random() * 0.25 : 1;
      const clock = lm && def.overclockable ? (lm.oc.profile === "boost" ? 1.25 : lm.oc.profile === "eco" ? 0.8 : lm.oc.profile === "manual" ? lm.oc.freq : 1) : 1;
      // an accelerator that has finished its share goes dark until everybody else has
      const part = busy ? steps.get(m.id) : undefined, shot = busy ? shots.get(m.id) : undefined, goal = shot !== undefined ? shot : part === "wait" ? 0.04 : part === "talk" ? 0.5 : 1;
      v.awake += (goal - v.awake) * (reduced ? 1 : 1 - Math.exp(-simDt * (goal > v.awake ? 14 : shot !== undefined ? 24 : 5)));
      const load = busy ? clock * v.awake : 0.42;
      v.root.alpha = this.moveGhost?.id === m.id ? 0.25 : isNew ? 0.72 + 0.12 * Math.sin(this.time * 4) : 1;
      v.body.tint = isNew ? 0x9fd6ff : status === "shutdown" || status === "cooldown" ? 0x9c7468 : !powered && def.category !== "power" && !design ? 0x8f8a84 : 0xffffff;
      const shake = !reduced && busy && strain > 72 && def.computeFlops > 0 ? (strain - 72) / 28 : 0;
      v.root.position.set(X + (Math.random() - 0.5) * shake * 1.6, Y + (Math.random() - 0.5) * shake * 1.6);
      v.lits.forEach((g, i) => {
        const n = reduced ? 0 : Math.sin(this.time * (5 + i * 2.3) + v.seed + i * 2) * 0.05 + (Math.random() - 0.5) * (0.05 + shake * 0.35);
        g.alpha = Math.max(0, Math.min(1, warm * flick * ((part || shot !== undefined ? 0.24 * v.awake : 0.24) + 0.58 * load + n * (part || shot !== undefined ? v.awake : 1))));
        g.tint = tempC > def.thermal.critical ? 0xff7a5a : clock > 1.1 ? 0xffd9b0 : clock < 0.9 ? 0xffb58a : 0xffffff;
      });
      v.lamps.forEach((lp, i) => {
        let on = 0;
        if (def.category === "power") on = rt && rt.networkId >= 0 ? 0.9 : 0;
        else if (part && part !== "work") on = part === "talk" ? 0.9 : i % 9 === 0 ? 0.5 : 0.04;
        else if (busy) on = Math.sin(this.time * (def.category === "compute" ? 9 : 5) * clock * (1 + (i % 7) * 0.13) + i * 2.1 + v.seed) > 0.2 ? 1 : 0.12;
        else if (powered) on = i % 9 === 0 ? 0.7 : 0.08;
        lp.alpha = on * flick * (status === "starting" ? warm : 1);
        lp.tint = m.defId === "tube-multiplier" ? 0x7fe8ff : look.lamp[def.category];
      });
      v.rotors.forEach((r) => { r.rotation += (status === "online" ? 13 : status === "starting" ? 13 * warm : 0) * dt * (speed > 0 ? 1 : 0); });
      if (v.dyn) {
        this.drawMechanism(v, busy, powered, status === "online", speed);
        if (moves(v.art)) {
          const io = lm && status === "online" ? readerState(c.game, m.id) : null, on = (status === "online" || (def.category === "power" && !!rt && rt.networkId >= 0)) && !design;
          const works = on && (io ? io.now === "reading" : busy && part !== "wait");
          v.turn += dt * speed * (io?.now === "rewinding" ? -15 : works ? (v.art.reels.length ? 4.2 : 7) : on && !v.art.reels.length ? 5 : 0);
          drawMotion(v.dyn as unknown as Pen, v.art, { time: on ? this.time : 0, turn: v.turn, seed: v.seed, on, busy: works, left: io?.left ?? 1, random: !!io?.random, load: s.facility.supplyW ? s.facility.deliveredW / s.facility.supplyW : 0 });
        }
      }
      // room light
      if (lm && !design) {
        const size = Math.max(W, H);
        if (v.lits.length && warm > 0) pool(cx, cy + 8, size * (3 + clock * 0.8), tempC > def.thermal.critical ? 0xff4a20 : look.glow, warm * flick * (0.1 + 0.2 * load));
        else if (m.defId === "williams-tube" && warm > 0) pool(cx - W * 0.2, cy, size * 2.2, 0x40ff90, 0.13 * warm);
        else if (def.supplyW > 0) pool(cx, cy, size * 2.1, 0xffa030, 0.1);
        else if (powered && def.category !== "cooling") pool(cx, cy, size * 1.8, this.look.ambient, 0.07 * warm);
      }
      // status outlines
      if (lm && def.category !== "power" && def.category !== "cooling") {
        if (status === "shutdown" || status === "cooldown") {
          const k = (Math.sin(this.time * 10) + 1) / 2;
          this.fxG.roundRect(X + 2, Y + 2, W - 4, H - 4, 5).stroke({ width: 2, color: PAL.red, alpha: 0.45 + 0.5 * k });
        } else if (tempC >= def.thermal.warning) {
          const k = (Math.sin(this.time * (tempC >= def.thermal.critical ? 9 : 4)) + 1) / 2;
          this.fxG.roundRect(X + 2, Y + 2, W - 4, H - 4, 5).stroke({ width: 1.6, color: tempC >= def.thermal.critical ? PAL.red : PAL.orange, alpha: 0.3 + 0.5 * k });
        } else if (rt && rt.networkId < 0 && !design) {
          this.fxG.roundRect(X + 2, Y + 2, W - 4, H - 4, 5).stroke({ width: 1.6, color: PAL.red, alpha: 0.35 + 0.3 * Math.sin(this.time * 5) });
        }
      }
      if (isNew) this.fxG.roundRect(X + 1, Y + 1, W - 2, H - 2, 5).stroke({ width: 1.4, color: 0xdff2ff, alpha: 0.9 });
      const af = this.applyFlash.get(m.id);
      if (af !== undefined) {
        const k = (this.time - af) / 0.9;
        if (k > 1 || k < 0) this.applyFlash.delete(m.id);
        else this.fxG.rect(X, Y, W, H).fill({ color: 0xcfeaff, alpha: 0.4 * (1 - k) * (1 - k) }).rect(X, Y + k * H, W, 2).fill({ color: 0xffffff, alpha: 0.9 * (1 - k) });
      }
      // particles (live only)
      if (lm && rt && !reduced && simDt > 0 && !design) {
        if (tempC > def.thermal.normal && Math.random() < ((tempC - def.thermal.normal) / 60) * simDt * 8) this.spawn(X + Math.random() * W, Y + Math.random() * H, (Math.random() - 0.5) * 6, -18 - Math.random() * 14, 1.4 + Math.random(), tempC > def.thermal.critical ? 0xff5030 : 0xffa040, 1.5, "ember");
        if ((status === "shutdown" || status === "cooldown" || tempC > def.thermal.critical) && Math.random() < simDt * 5) this.spawn(cx + (Math.random() - 0.5) * W * 0.5, Y + 6, (Math.random() - 0.5) * 5, -12, 2.5, 0x6a625a, 4, "smoke");
        if (shake > 0.4 && Math.random() < simDt * shake * 5) { const px = X + 10 + Math.random() * (W - 20), py = Y + 10 + Math.random() * (H - 20); for (let i = 0; i < 4; i++) this.spawn(px, py, (Math.random() - 0.5) * 120, -Math.random() * 70, 0.35, 0xffe2a0, 1.1, "spark"); }
        if (def.fanStrength > 0 && status === "online" && def.extractionW === 0 && Math.random() < simDt * 9) {
          const dir = facing(m.rot), [fx, fy] = DIRS[dir], [px, py] = DIRS[(dir + 1) % 4];
          const lat = (Math.random() - 0.5) * TS * 2.2;
          this.spawn(cx + fx * TS * 0.4 + px * lat * 0.3, cy + fy * TS * 0.4 + py * lat * 0.3, fx * 70 + px * lat * 0.2, fy * 70 + py * lat * 0.2, (def.fanRange * TS) / 70, PAL.ice, 1.2, "air");
        }
        if (def.extractionW > 0 && status === "online" && Math.random() < simDt * 10) {
          const an = Math.random() * Math.PI * 2, rr = TS * 2.4;
          this.spawn(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr, -Math.cos(an) * 45, -Math.sin(an) * 45, 1, PAL.ice, 1.1, "air");
        }
      }
    }
    for (let i = pi; i < this.poolSprites.length; i++) this.poolSprites[i].visible = false;

    this.drawPulses(live, simDt);
    this.drawNotes(live);
    this.drawParticles(dt * Math.max(speed, 0.25));
    this.drawOverlay();
    this.drawGhost();
    this.drawZones(l);
    this.drawHeatBadges(l, heatOn);
    this.drawBadges();
    this.drawMoth();
    this.drawPopups();
    this.drawTooltip();
  }

  /** How much each quantum chip still remembers of the run it is in: bright at the start of every piece, then down its own curve. */
  private shots(simDt: number): Map<string, number> {
    const g = this.client.game, out = new Map<string, number>();
    if (g.era.signature !== "coherence" || g.state.design) return out;
    this.shotAt = (this.shotAt + simDt / SHOT_SEC) % 1;
    for (const c of g.state.facility.clusters) {
      const micros = circuitOn(g, c);
      if (!micros) continue;
      const y = coherenceOf(g, c, micros), n = Math.max(1, Math.round(y.length / y.piece)), at = (this.shotAt * n) % 1;
      for (const id of c.computeIds) out.set(id, y.memory > 0 ? Math.max(0.03, Math.exp((-at * y.piece) / y.memory)) : 0.03);
    }
    return out;
  }

  /** What every accelerator in a training group is doing at this moment of the step. */
  private trainingSteps(simDt: number): Map<string, StepPart> {
    const g = this.client.game, out = new Map<string, StepPart>();
    this.training = [];
    if (g.era.signature !== "sync" || g.state.design) return out;
    this.stepAt = (this.stepAt + (simDt * 10) / STEP_TICKS) % 1;
    for (const c of g.state.facility.clusters) {
      const share = shareOn(g, c), y = share > 0 ? syncOf(g, c, share) : null;
      if (!y || y.runners.length < 2) continue;
      this.training.push(y);
      for (const r of y.runners) out.set(r.id, stepPart(y, r, this.stepAt));
    }
    return out;
  }

  /** Light on its way from the racks through their switch and on to the next one, while a group compares notes. */
  private drawNotes(live: Layout) {
    const g = this.pulsesG, topo = this.client.game.topology();
    const mid = (id: string) => { const m = live.modules[id], f = footprint(MODULE_MAP[m.defId], m.rot); return [(m.x + f.w / 2) * TS, (m.y + f.h / 2) * TS]; };
    for (const y of this.training) {
      const at = (this.stepAt - (1 - y.talk)) / Math.max(0.02, y.talk);
      if (at < 0 || at > 1) continue;
      const hubs = [...new Set(y.runners.map((r) => topo.islands[r.id]).filter(Boolean))], glow = Math.sin(at * Math.PI);
      const beam = (a: number[], b: number[], k: number, wide: number) => { g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: wide * 3, color: 0x35e0c6, alpha: 0.16 * glow }); g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ width: wide, color: 0xc9fff4, alpha: 0.75 * glow }); g.circle(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, wide * 1.9).fill({ color: 0xffffff, alpha: glow }); };
      for (const r of y.runners) if (topo.islands[r.id]) { const k = Math.abs(((at * 4) % 2) - 1); beam(mid(r.id), mid(topo.islands[r.id]), k, 1.5); }
      for (let i = 1; i < hubs.length; i++) beam(mid(hubs[i - 1]), mid(hubs[i]), (at * 3) % 1, 2);
    }
  }

  /** Hands, screens and card feeds that move inside a cabinet. */
  private drawMechanism(v: ModVis, busy: boolean, powered: boolean, online: boolean, speed: number) {
    const g = v.dyn!, a = v.art, tm = this.time;
    g.clear();
    const spin = (busy ? 1 : powered ? 0.2 : 0) * (speed > 0 ? 1 : 0);
    a.dials.forEach((d, i) => {
      const an = Math.floor(tm * spin * (6 - i * 2) + v.seed + i) * 0.628;
      g.moveTo(d.x - Math.cos(an) * 2, d.y - Math.sin(an) * 2).lineTo(d.x + Math.cos(an) * d.r, d.y + Math.sin(an) * d.r).stroke({ width: 1.5, color: 0xa8321e, cap: "round" });
      g.circle(d.x, d.y, 1.5).fill(0x2a2014);
    });
    if (a.crt && online) {
      const n = 8, st = (a.crt.r * 1.36) / n, ph = Math.floor(tm * (busy ? 7 : 1));
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const dx = (x - (n - 1) / 2) * st, dy = (y - (n - 1) / 2) * st;
        if (dx * dx + dy * dy > a.crt.r * a.crt.r * 0.74) continue;
        if (Math.sin(x * 3.1 + y * 5.7 + ph * 1.3 + v.seed) > -0.1) g.circle(a.crt.x + dx, a.crt.y + dy, 1).fill({ color: 0x8dffb8, alpha: 0.95 });
        else g.rect(a.crt.x + dx - 1.1, a.crt.y + dy - 0.4, 2.2, 0.8).fill({ color: 0x4fd88a, alpha: 0.6 });
      }
    }
    for (const mm of a.mercury) for (let k = 0; k < 5; k++) {
      const p = (k / 5 + tm * (busy ? 0.75 : 0.12) * (speed > 0 ? 1 : 0)) % 1;
      g.ellipse(mm.x + p * mm.w, mm.y, 4, mm.h * 0.55).fill({ color: 0xc9a8ff, alpha: online ? 0.9 * Math.sin(p * Math.PI) : 0.1 });
    }
    if (a.cards) {
      const cd = a.cards, k = busy ? (tm * 1.8 * (speed > 0 ? 1 : 0)) % 1 : 1;
      for (let i = 0; i < 3; i++) g.rect(cd.x + (i % 2), cd.y + cd.h - 5 - i * 2.4, cd.w - 1, 2).fill({ color: 0xe9dcc0, alpha: 0.95 });
      if (busy) g.rect(cd.x, cd.y + k * (cd.h - 8), cd.w, 2.4).fill({ color: 0xfff6dc, alpha: 1 });
    }
  }

  /** Smooth colour between tile centres, plus a line wherever tubes start to lose output. */
  private updateHeat() {
    const f = this.client.state.facility, W = f.width, H = f.height, T = f.temps, L = this.client.game.era.heat;
    const at = (x: number, y: number) => T[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
    const ctx = this.heatCanvas.getContext("2d")!;
    const w = W * HEAT_RES, h = H * HEAT_RES, img = ctx.createImageData(w, h), px = img.data;
    for (let j = 0, o = 0; j < h; j++) {
      const gy = (j + 0.5) / HEAT_RES - 0.5, y0 = Math.floor(gy), fy = gy - y0;
      for (let i = 0; i < w; i++, o += 4) {
        const gx = (i + 0.5) / HEAT_RES - 0.5, x0 = Math.floor(gx), fx = gx - x0;
        const a = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx, b = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
        const c = heatRgb(a * (1 - fy) + b * fy, L);
        px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.heatTex.source.update();
    // contour lines by marching squares over the tile centres
    const g = this.heatG;
    g.clear();
    for (const [level, width] of [[L.normal, 1.4], [L.warning, 1.8], [L.critical, 2.4], [L.shutdown, 3]] as const) {
      let any = false;
      for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
        const c = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)].map((v) => v - level);
        const cut = (i: number, j: number) => c[i] / (c[i] - c[j]);
        const pts: [number, number][] = [];
        if (c[0] > 0 !== c[1] > 0) pts.push([x + cut(0, 1), y]);
        if (c[1] > 0 !== c[2] > 0) pts.push([x + 1, y + cut(1, 2)]);
        if (c[3] > 0 !== c[2] > 0) pts.push([x + cut(3, 2), y + 1]);
        if (c[0] > 0 !== c[3] > 0) pts.push([x, y + cut(0, 3)]);
        for (let k = 0; k + 1 < pts.length; k += 2) {
          const q = [pts[k], pts[k + 1]].map(([a, b]) => [Math.max(0, Math.min(W, a + 0.5)) * TS, Math.max(0, Math.min(H, b + 0.5)) * TS]);
          g.moveTo(q[0][0], q[0][1]).lineTo(q[1][0], q[1][1]); any = true;
        }
      }
      if (any) g.stroke({ width, color: 0xffffff, alpha: 0.75, cap: "round" });
    }
  }

  /** Which distributor every rack hangs on: always on the plan, and in the hall while one of them is in trouble or under the pointer. */
  private drawZones(l: Layout) {
    const s = this.client.state, game = this.client.game;
    if (game.era.signature === "sync") { this.drawIslands(l); return; }
    if (game.era.signature === "coherence") { this.drawShaking(l); return; }
    if (game.era.signature !== "traffic") return;
    const topo = s.design ? game.draftTopology() : game.topology(), o = s.design ? null : s.traffic.outage, dark = !!o && s.tick >= o.from, g = this.overlayG;
    const asked = this.hoverModule ? topo?.zones[this.hoverModule] : null, mods = !topo ? [] : Object.values(l.modules).filter((m) => topo.zones[m.id] && (s.design || o?.zone === topo.zones[m.id] || asked === topo.zones[m.id]));
    while (this.zoneTexts.length < mods.length) { const tx = new Text({ text: "", resolution: 3, style: { fontFamily: "Chakra Petch, sans-serif", fontSize: 11, fontWeight: "700", fill: 0xffffff } }); tx.anchor.set(0.5); this.labels.addChild(tx); this.zoneTexts.push(tx); }
    const order = s.design && topo ? topo.zoneList : null;
    this.zoneTexts.forEach((tx, i) => {
      const m = mods[i];
      tx.visible = !!m;
      if (!m || !topo) return;
      const zone = topo.zones[m.id], fp = footprint(MODULE_MAP[m.defId], m.rot), X = m.x * TS, Y = m.y * TS, W = fp.w * TS, H = fp.h * TS, hit = o?.zone === zone, n = order ? String(order.indexOf(zone) + 1) : zoneLabel(game, zone);
      const color = hit ? (dark ? PAL.red : PAL.orange) : CLUSTER_COLORS[(Number(n) + 2) % CLUSTER_COLORS.length];
      if (hit && dark) g.rect(X + 2, Y + 2, W - 4, H - 4).fill({ color: 0x02040a, alpha: 0.6 });
      g.roundRect(X + 1.5, Y + 1.5, W - 3, H - 3, 4).stroke({ width: hit ? 2.2 : 1.6, color, alpha: hit ? 0.55 + 0.45 * Math.sin(this.time * (dark ? 5 : 9)) : 0.75 });
      g.circle(X + 10, Y + 10, 7.6).fill({ color: 0x060a12, alpha: 0.95 }).stroke({ width: 1.6, color });
      if (tx.text !== n) tx.text = n;
      tx.position.set(X + 10, Y + 9.6);
    });
  }

  /** Which compressor shakes which chip, and where a shield stops it: always on the plan, in the hall around the part under the pointer. */
  private drawShaking(l: Layout) {
    const s = this.client.state, game = this.client.game, topo = s.design ? game.draftTopology() : game.topology(), g = this.overlayG;
    if (!topo) return;
    const mid = (id: string) => { const m = l.modules[id], f = footprint(MODULE_MAP[m.defId], m.rot); return [(m.x + f.w / 2) * TS, (m.y + f.h / 2) * TS]; };
    const asked = this.hoverModule, shown = (a: string, b: string) => !!s.design || asked === a || asked === b;
    for (const m of Object.values(l.modules)) {
      const d = MODULE_MAP[m.defId], f = footprint(d, m.rot);
      if (d.helium && (s.design || asked === m.id)) g.roundRect((m.x - SHAKE_REACH) * TS, (m.y - SHAKE_REACH) * TS, (f.w + SHAKE_REACH * 2) * TS, (f.h + SHAKE_REACH * 2) * TS, 16).fill({ color: 0xff7a5a, alpha: 0.05 }).stroke({ width: 1.2, color: 0xff9a78, alpha: 0.35 });
      if (d.coherence && s.design && !topo.cryo[m.id]) g.roundRect(m.x * TS + 1.5, m.y * TS + 1.5, TS - 3, TS - 3, 4).stroke({ width: 2, color: PAL.orange, alpha: 0.6 + 0.4 * Math.sin(this.time * 5) });
    }
    for (const [chip, list] of Object.entries(topo.shaken)) for (const { by, shielded } of list) {
      if (!l.modules[chip] || !l.modules[by] || !shown(chip, by)) continue;
      const [x0, y0] = mid(by), [x1, y1] = mid(chip), len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len, color = shielded ? 0x8effc8 : 0xff6a4a, n = 30;
      for (let k = 0; k <= n; k++) { const u = k / n, amp = (shielded ? 1.5 * (1 - u) : 5) * Math.sin(Math.PI * Math.min(1, u * 4)), q = Math.sin(u * len * 0.24 - this.time * 14) * amp, x = x0 + (x1 - x0) * u + nx * q, y = y0 + (y1 - y0) * u + ny * q; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke({ width: shielded ? 1.2 : 2, color, alpha: shielded ? 0.5 : 0.85 });
    }
  }

  /** Which accelerators share a fast switch: always on the plan, and in the hall while one of them is under the pointer. */
  private drawIslands(l: Layout) {
    const s = this.client.state, game = this.client.game, topo = s.design ? game.draftTopology() : game.topology(), g = this.overlayG;
    const all = !topo ? [] : Object.values(l.modules).filter((m) => MODULE_MAP[m.defId].trains || MODULE_MAP[m.defId].joins), hubOf = (id: string) => topo?.islands[id] ?? id, asked = this.hoverModule ? hubOf(this.hoverModule) : null;
    const mods = s.design ? all : all.filter((m) => all.some((k) => k.id === this.hoverModule) && hubOf(m.id) === asked), order = [...new Set(all.filter((m) => MODULE_MAP[m.defId].joins || !topo?.islands[m.id]).map((m) => m.id))].sort();
    while (this.zoneTexts.length < mods.length) { const tx = new Text({ text: "", resolution: 3, style: { fontFamily: "Chakra Petch, sans-serif", fontSize: 11, fontWeight: "700", fill: 0xffffff } }); tx.anchor.set(0.5); this.labels.addChild(tx); this.zoneTexts.push(tx); }
    this.zoneTexts.forEach((tx, i) => {
      const m = mods[i];
      tx.visible = !!m;
      if (!m) return;
      const hub = hubOf(m.id), alone = hub === m.id && !MODULE_MAP[m.defId].joins, color = alone ? PAL.orange : CLUSTER_COLORS[(order.indexOf(hub) + 5) % CLUSTER_COLORS.length], fp = footprint(MODULE_MAP[m.defId], m.rot), X = m.x * TS, Y = m.y * TS, n = alone ? "!" : String(order.indexOf(hub) + 1);
      g.roundRect(X + 1.5, Y + 1.5, fp.w * TS - 3, fp.h * TS - 3, 4).stroke({ width: 1.8, color, alpha: 0.85 });
      g.circle(X + 10, Y + 10, 7.6).fill({ color: 0x060a12, alpha: 0.95 }).stroke({ width: 1.6, color });
      if (tx.text !== n) tx.text = n;
      tx.position.set(X + 10, Y + 9.6);
    });
  }

  /** The exact reading on every machine, ringed in the colour of its own limits. */
  private drawHeatBadges(l: Layout, on: boolean) {
    const f = this.client.state.facility;
    const mods = on ? Object.values(l.modules).filter((m) => f.runtime[m.id] && MODULE_MAP[m.defId].category !== "power") : [];
    while (this.heatTexts.length < mods.length) {
      const tx = new Text({ text: "", resolution: 3, style: { fontFamily: "Chakra Petch, sans-serif", fontSize: 14, fontWeight: "700", fill: 0xffffff } });
      tx.anchor.set(0.5);
      this.labels.addChild(tx);
      this.heatTexts.push(tx);
    }
    this.heatTexts.forEach((tx, i) => {
      const m = mods[i];
      tx.visible = !!m;
      if (!m) return;
      const def = MODULE_MAP[m.defId], fp = footprint(def, m.rot), temp = f.runtime[m.id].tempC, zone = heatZone(temp, def.thermal);
      const label = Math.round(temp) + "°";
      if (tx.text !== label) tx.text = label;
      const small = fp.w === 1 && fp.h === 1, sc = small ? 0.8 : 1, w = (tx.width / tx.scale.x + 14) * sc, h = 20 * sc;
      const x = (m.x + fp.w / 2) * TS, y = (m.y + fp.h / 2) * TS;
      this.overlayG.roundRect(x - w / 2, y - h / 2, w, h, h / 2).fill({ color: 0x0b0a10, alpha: 0.88 * this.heatMix }).stroke({ width: zone ? 2.4 : 1.4, color: ZONE_COLORS[zone], alpha: this.heatMix });
      if (zone >= 2) this.overlayG.roundRect(m.x * TS + 1, m.y * TS + 1, fp.w * TS - 2, fp.h * TS - 2, 6).stroke({ width: 2.4, color: ZONE_COLORS[zone], alpha: this.heatMix * (0.6 + 0.4 * Math.sin(this.time * 5)) });
      tx.scale.set(sc);
      tx.alpha = this.heatMix;
      tx.position.set(x, y - 0.5);
    });
  }

  private drawRoutes(l: Layout) {
    const g = this.routesG, lg = this.linksG;
    g.clear(); lg.clear();
    const trace = (p: number[][]) => {
      g.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) {
        // round every corner by a third of a tile
        const [ax, ay] = p[i - 1], [bx, by] = p[i], [dx, dy] = p[i + 1];
        const l1 = Math.hypot(bx - ax, by - ay) || 1, l2 = Math.hypot(dx - bx, dy - by) || 1, r = Math.min(15, l1 / 2, l2 / 2);
        g.lineTo(bx - ((bx - ax) / l1) * r, by - ((by - ay) / l1) * r).quadraticCurveTo(bx, by, bx + ((dx - bx) / l2) * r, by + ((dy - by) / l2) * r);
      }
      g.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    };
    for (const r of l.routes) {
      const power = r.kind === "power", off = power ? -4.5 : 4.5;
      const path = r.path.map((p) => [(p.x + 0.5) * TS + off, (p.y + 0.5) * TS + off]);
      const w = power ? 5 : 4;
      trace(path.map(([x, y]) => [x + 1, y + 3])); g.stroke({ width: w + 1.5, color: 0x000000, alpha: 0.45, join: "round", cap: "round" });
      trace(path); g.stroke({ width: w, color: power ? 0x5e2608 : 0x0d3b4a, join: "round", cap: "round" });
      trace(path); g.stroke({ width: w - 2.2, color: power ? 0xe0702a : 0x35b4d8, join: "round", cap: "round" });
      trace(path.map(([x, y]) => [x - 0.7, y - 0.9])); g.stroke({ width: 0.8, color: 0xffffff, alpha: 0.4, join: "round", cap: "round" });
    }
    // short plugs where cabinets touch
    const occ = new Map<string, ModuleInstance>();
    for (const m of Object.values(l.modules)) for (const q of moduleTiles(m)) occ.set(q.x + "," + q.y, m);
    for (const m of Object.values(l.modules)) for (const q of moduleTiles(m)) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const n = occ.get(q.x + dx + "," + (q.y + dy));
      if (!n || n.id === m.id) continue;
      const ex = (q.x + (dx ? 1 : 0.5)) * TS, ey = (q.y + (dy ? 1 : 0.5)) * TS;
      const data = MODULE_MAP[m.defId].dataNode && MODULE_MAP[n.defId].dataNode;
      const plug = (o: number, color: number) => { const x = dx ? ex - 4 : ex + o - 2, y = dx ? ey + o - 2 : ey - 4, w = dx ? 8 : 4, h = dx ? 4 : 8; lg.roundRect(x - 1, y - 1, w + 2, h + 2, 2).fill(0x0c0805).roundRect(x, y, w, h, 1.4).fill(color); };
      plug(-6, 0xe0702a);
      if (data) plug(6, 0x35b4d8);
    }
  }

  /** Finds the clusters on the floor and a clear place for each tag. */
  private regroup(l: Layout) {
    const f = this.client.state.facility, game = this.client.game;
    const topo = this.client.state.design ? game.draftTopology()! : game.topology();
    const w = this.client.state.design ? 176 : 124, h = 27;
    const blocks: { x: number; y: number; w: number; h: number; k: number }[] = [];
    for (const m of Object.values(l.modules)) { const fp = footprint(MODULE_MAP[m.defId], m.rot); blocks.push({ x: m.x * TS, y: m.y * TS, w: fp.w * TS, h: fp.h * TS, k: 5 }); }
    for (const r of l.routes) for (const p of r.path.slice(1, -1)) blocks.push({ x: p.x * TS + 10, y: p.y * TS + 10, w: TS - 20, h: TS - 20, k: 4 });
    this.groups = topo.clusters.map((c, i): Group => ({ id: c.id, label: String.fromCharCode(65 + (i % 26)), color: CLUSTER_COLORS[i % CLUSTER_COLORS.length], mods: c.moduleIds, edges: [], tag: { x: 0, y: 0 } })).filter((c) => c.mods.length > 1);
    for (const c of this.groups) {
      const tiles = c.mods.flatMap((id) => (l.modules[id] ? moduleTiles(l.modules[id]) : [])), own = new Set(tiles.map((q) => q.x + "," + q.y));
      for (const q of tiles) for (const [dx, dy] of DIRS) {
        if (own.has(q.x + dx + "," + (q.y + dy))) continue;
        const x = (q.x + (dx > 0 ? 1 : 0)) * TS, y = (q.y + (dy > 0 ? 1 : 0)) * TS;
        c.edges.push(dx ? [x, y, x, y + TS] : [x, y, x + TS, y]);
      }
      let best = Infinity;
      for (const id of c.mods) {
        const m = l.modules[id];
        if (!m) continue;
        const fp = footprint(MODULE_MAP[m.defId], m.rot), X = m.x * TS, Y = m.y * TS, mw = fp.w * TS, mh = fp.h * TS;
        const spots: [number, number, number][] = [X, X + mw - w, X + (mw - w) / 2].flatMap((x, i): [number, number, number][] => [[x, Y - h - 1, i * 60], [x, Y + mh + 5, 500 + i * 60]]);
        spots.push([X + mw + 6, Y + 4, 900], [X - w - 6, Y + 4, 900]);
        for (const [x, y, bias] of spots) {
          let cost = bias + y * 0.6 + x * 0.25;
          if (x < -EDGE + 4 || x + w > f.width * TS + EDGE - 4 || y < -32 || y + h > f.height * TS + EDGE) cost += 1e5;
          for (const b of blocks) cost += Math.max(0, Math.min(x + w, b.x + b.w) - Math.max(x, b.x)) * Math.max(0, Math.min(y + h, b.y + b.h) - Math.max(y, b.y)) * b.k;
          if (cost < best) { best = cost; c.tag = { x: Math.round(x), y: Math.round(y) }; }
        }
      }
      blocks.push({ x: c.tag.x, y: c.tag.y, w, h, k: 8 });
    }
  }

  private outline(g: Graphics, c: Group, alpha: number) {
    for (const [x0, y0, x1, y1] of c.edges) g.moveTo(x0, y0).lineTo(x1, y1);
    g.stroke({ width: 2.2, color: c.color, alpha, cap: "round" });
  }

  /** What a part at this spot would become a member of. Only parts that exchange data belong to clusters. */
  private touching(l: Layout, defId: string, x: number, y: number, rot: Rotation, ignore: string | null): string[] | null {
    if (!MODULE_MAP[defId].dataNode) return null;
    const others = Object.values(l.modules).filter((m) => m.id !== ignore && MODULE_MAP[m.defId].dataNode);
    if (!others.length) return null;
    const by = new Map(others.flatMap((m) => moduleTiles(m).map((q): [string, ModuleInstance] => [q.x + "," + q.y, m])));
    const names = new Set<string>();
    for (const q of moduleTiles({ defId, x, y, rot })) for (const [dx, dy] of DIRS) {
      const n = by.get(q.x + dx + "," + (q.y + dy));
      if (n) names.add(this.groups.find((c) => c.mods.includes(n.id))?.label ?? modName(n.defId));
    }
    return [...names];
  }

  /** Whether this spot is exactly in front of a board's fast socket. */
  private freeSocket(l: Layout, m: { defId: string; x: number; y: number; rot: Rotation }): boolean {
    const key = (q: GridPoint[]) => q.map((p) => p.x + "," + p.y).sort().join("|"), here = key(moduleTiles(m));
    return Object.values(l.modules).some((b) => MODULE_MAP[b.defId].socket && b.id !== this.moveGhost?.id && key(socketTiles(b)) === here);
  }

  /** Whether a channel that touches this spot still has room for a reader. */
  private freeChannel(l: Layout, m: { defId: string; x: number; y: number; rot: Rotation }): boolean {
    const game = this.client.game, topo = this.client.state.design ? game.draftTopology() : game.topology(), moved = this.moveGhost?.id;
    const near = new Set(moduleTiles(m).flatMap((q) => DIRS.map(([dx, dy]) => q.x + dx + "," + (q.y + dy))));
    return Object.values(topo?.lines ?? {}).flat().some((d) => l.modules[d.channel] && moduleTiles(l.modules[d.channel]).some((q) => near.has(q.x + "," + q.y)) && d.readers.filter((id) => id !== moved).length < READERS_PER_CHANNEL);
  }

  private drawPulses(live: Layout, simDt: number) {
    const g = this.pulsesG;
    g.clear();
    if (this.client.state.design) return;
    const s = this.client.state;
    const reduced = this.client.settings.reducedEffects;
    for (const r of live.routes) {
      const a = s.facility.runtime[r.a], b = s.facility.runtime[r.b];
      if (!a || !b) continue;
      const active = r.kind === "power" ? a.networkId >= 0 : (a.busy || b.busy) && live.modules[r.a].status === "online" && live.modules[r.b].status === "online";
      if (!active) continue;
      const pts = r.path.map((p) => [(p.x + 0.5) * TS + (r.kind === "power" ? -4.5 : 4.5), (p.y + 0.5) * TS + (r.kind === "power" ? -4.5 : 4.5)]);
      const len = pts.length - 1;
      if (len < 1) continue;
      const color = r.kind === "power" ? 0xffa040 : 0x7fe8ff;
      const count = Math.max(1, Math.round(len / (reduced ? 4 : 2)));
      const speed = r.kind === "power" ? 2.2 : 3.4;
      const tt = this.time * speed * (this.client.paused ? 0 : 1);
      for (let k = 0; k < count; k++) {
        let pos = (tt + (k * len) / count + (r.id.charCodeAt(r.id.length - 1) % 7) * 0.37) % len;
        if (r.kind === "data" && k % 2) pos = len - pos;
        const i = Math.floor(pos), f = pos - i;
        const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
        g.circle(x, y, 1.9).fill({ color: 0xffffff, alpha: 0.9 }).circle(x, y, 4.6).fill({ color, alpha: 0.4 }).circle(x, y, 9).fill({ color, alpha: 0.12 });
      }
    }
    void simDt;
  }

  private spawn(x: number, y: number, vx: number, vy: number, life: number, color: number, size: number, kind: Particle["kind"]) {
    const max = this.client.settings.reducedEffects ? 120 : 520;
    if (this.particles.length >= max) return;
    this.particles.push({ x, y, vx, vy, life, max: life, color, size, kind });
  }

  private burstAt(x: number, y: number, kind: "spark" | "dust") {
    const n = this.client.settings.reducedEffects ? 6 : kind === "spark" ? 40 : 16;
    for (let i = 0; i < n; i++) {
      const an = Math.random() * Math.PI * 2, sp = kind === "spark" ? 60 + Math.random() * 140 : 20 + Math.random() * 40;
      this.spawn(x, y, Math.cos(an) * sp, Math.sin(an) * sp, kind === "spark" ? 0.5 + Math.random() * 0.6 : 0.6, kind === "spark" ? 0xffd27a : 0xc9a05a, kind === "spark" ? 1.6 : 2, kind);
    }
  }

  burst(moduleId: string, kind: "spark" | "dust") {
    const m = this.client.state.facility.live.modules[moduleId];
    if (!m) return;
    const f = footprint(MODULE_MAP[m.defId], m.rot);
    this.burstAt((m.x + f.w / 2) * TS, (m.y + f.h / 2) * TS, kind);
  }

  private drawParticles(dt: number) {
    const g = this.particlesG;
    g.clear();
    const keep: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === "spark") { p.vy += 160 * dt; p.vx *= 0.97; }
      if (p.kind === "ember") p.vx += Math.sin(p.y * 0.1) * 4 * dt;
      const k = p.life / p.max;
      if (p.kind === "air") {
        g.moveTo(p.x, p.y).lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06).stroke({ width: 1, color: p.color, alpha: 0.35 * Math.sin(k * Math.PI) });
      } else if (p.kind === "smoke") {
        g.circle(p.x, p.y, p.size * (2 - k) * 2).fill({ color: p.color, alpha: 0.12 * k });
      } else {
        g.circle(p.x, p.y, p.size * (p.kind === "dust" ? 1 : k + 0.3)).fill({ color: p.color, alpha: Math.min(1, k * 1.3) });
      }
      keep.push(p);
    }
    this.particles = keep;
  }

  private drawOverlay() {
    const g = this.overlayG;
    g.clear();
    const c = this.client, s = c.state, ui = c.ui, l = this.layout();
    // fan lanes in design mode or while placing a fan
    const sel = ui.selection;
    for (const m of Object.values(l.modules)) {
      if (!MODULE_MAP[m.defId].fanStrength) continue;
      // always shown for the unit under the pointer or in the Inspector
      const own = m.id === this.hoverModule || (sel?.kind === "module" && sel.id === m.id);
      if (own || s.design || ui.heatmap) this.drawCooling(g, m, own ? 0.2 : ui.heatmap ? 0.02 : 0.06, own || ui.heatmap);
    }
    // which machines belong together: always visible in Design Mode, otherwise on hover or once there are several
    for (const c of this.groups) {
      const hot = !!this.hoverModule && c.mods.includes(this.hoverModule);
      if (s.design || hot || this.example) this.outline(g, c, this.example ? 0.8 : 0.95);
      else if (this.groups.length > 1) this.outline(g, c, 0.4);
    }
    // readers that no channel serves do nothing; say so where they stand
    const topo = s.design ? c.game.draftTopology() : c.game.topology();
    for (const id of topo?.loose ?? []) {
      const m = l.modules[id];
      if (!m) continue;
      const f = footprint(MODULE_MAP[m.defId], m.rot), x = m.x * TS, y = m.y * TS, w = f.w * TS, h = f.h * TS, k = 0.55 + 0.35 * Math.sin(this.time * 4);
      g.roundRect(x + 1, y + 1, w - 2, h - 2, 5).stroke({ width: 2, color: PAL.orange, alpha: k });
      g.circle(x + w - 7, y + 7, 7).fill({ color: 0x1a0e06, alpha: 0.95 }).stroke({ width: 1.4, color: PAL.orange });
      g.moveTo(x + w - 10, y + 4).lineTo(x + w - 4, y + 10).stroke({ width: 1.8, color: PAL.orange, cap: "round" });
    }
    // while a plug-in part is in hand, every free socket shows where it goes
    const holding = ui.tool === "place" && ui.placeDef ? MODULE_MAP[ui.placeDef] : this.moveGhost ? MODULE_MAP[l.modules[this.moveGhost.id]?.defId ?? ""] : null;
    if (holding?.plugs) for (const m of Object.values(l.modules)) {
      if (!MODULE_MAP[m.defId].socket || topo?.sockets[m.id]) continue;
      const q = socketTiles(m), x = Math.min(...q.map((p) => p.x)) * TS, y = Math.min(...q.map((p) => p.y)) * TS, w = (Math.max(...q.map((p) => p.x)) + 1) * TS - x, h = (Math.max(...q.map((p) => p.y)) + 1) * TS - y;
      g.roundRect(x + 2, y + 2, w - 4, h - 4, 4).fill({ color: 0xffffff, alpha: 0.10 + 0.08 * Math.sin(this.time * 5) }).stroke({ width: 2, color: 0xfff0c0, alpha: 0.9 });
    }
    // cluster selection
    const clusterIdx = (id: string) => s.facility.clusters.findIndex((cl) => cl.id === id);
    if (sel?.kind === "cluster") {
      const cl = s.facility.clusters.find((x) => x.id === sel.id);
      if (cl) {
        const col = CLUSTER_COLORS[clusterIdx(cl.id) % CLUSTER_COLORS.length];
        for (const id of cl.moduleIds) {
          const m = s.facility.live.modules[id];
          if (!m) continue;
          const f = footprint(MODULE_MAP[m.defId], m.rot);
          g.roundRect(m.x * TS + 1, m.y * TS + 1, f.w * TS - 2, f.h * TS - 2, 6).fill({ color: col, alpha: 0.08 }).stroke({ width: 2, color: col, alpha: 0.6 + 0.3 * Math.sin(this.time * 3) });
        }
      }
    }
    if (sel?.kind === "module") {
      const m = l.modules[sel.id];
      if (m) this.brackets(g, m, PAL.amber, 1);
    }
    for (const id of ui.areaSel) { const m = l.modules[id]; if (m) this.brackets(g, m, PAL.amberSoft, 0.7); }
    if (this.hoverModule && ui.tool !== "place") {
      const m = l.modules[this.hoverModule];
      if (m) {
        const f = footprint(MODULE_MAP[m.defId], m.rot);
        g.roundRect(m.x * TS + 1, m.y * TS + 1, f.w * TS - 2, f.h * TS - 2, 6).stroke({ width: 1, color: ui.tool === "delete" ? PAL.red : 0xffffff, alpha: 0.5 });
      }
    }
    if (this.areaRect) {
      const a = this.areaRect;
      g.rect(a.x0 * TS, a.y0 * TS, (a.x1 - a.x0 + 1) * TS, (a.y1 - a.y0 + 1) * TS).fill({ color: PAL.amber, alpha: 0.07 }).stroke({ width: 1.5, color: PAL.amber, alpha: 0.9 });
    }
    // removed-from-live ghosts in design mode
    if (s.design) {
      for (const m of Object.values(s.facility.live.modules)) {
        if (s.design.draft.modules[m.id]) continue;
        const f = footprint(MODULE_MAP[m.defId], m.rot);
        const x = m.x * TS, y = m.y * TS, w = f.w * TS, h = f.h * TS;
        g.rect(x + 3, y + 3, w - 6, h - 6).stroke({ width: 1, color: PAL.red, alpha: 0.6 });
        g.moveTo(x + 6, y + 6).lineTo(x + w - 6, y + h - 6).moveTo(x + w - 6, y + 6).lineTo(x + 6, y + h - 6).stroke({ width: 1, color: PAL.red, alpha: 0.5 });
      }
    }
    // cable tool
    if ((ui.tool === "power" || ui.tool === "data") && s.design) {
      const col = ui.tool === "power" ? PAL.orange : PAL.cyan;
      if (ui.cableFrom) {
        const m = l.modules[ui.cableFrom];
        if (m) this.brackets(g, m, col, 1);
        const target = this.hoverModule;
        const key = ui.cableFrom + ">" + target + ":" + s.design.revision + ui.tool;
        if (key !== this.previewKey) {
          this.previewKey = key;
          this.previewPath = target && target !== ui.cableFrom ? findRoute(l, s.facility.width, s.facility.height, ui.cableFrom, target, ui.tool) : null;
        }
        if (this.previewPath) {
          const pts = this.previewPath.map((p) => [(p.x + 0.5) * TS, (p.y + 0.5) * TS]);
          g.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
          g.stroke({ width: 3, color: col, alpha: 0.5 + 0.3 * Math.sin(this.time * 8) });
        }
      }
    }
    // diagnostic pulse
    const d = s.diagnostics;
    if (d.pulseUntil > s.tick) {
      const k = 1 - (d.pulseUntil - s.tick) / 40;
      const W = s.facility.width * TS, H = s.facility.height * TS;
      const target = d.pulseTarget ? s.facility.live.modules[d.pulseTarget] : null;
      let ox = W / 2, oy = H / 2;
      if (target) { const f = footprint(MODULE_MAP[target.defId], target.rot); ox = (target.x + f.w / 2) * TS; oy = (target.y + f.h / 2) * TS; }
      for (let r = 0; r < 3; r++) {
        const rr = ((k * 2 + r / 3) % 1) * Math.max(W, H) * 0.9;
        g.circle(ox, oy, rr).stroke({ width: 2, color: PAL.cyan, alpha: 0.5 * (1 - rr / (Math.max(W, H) * 0.9)) });
      }
      // highlight active data routes
      for (const r of s.facility.live.routes) {
        const pts = r.path.map((p) => [(p.x + 0.5) * TS, (p.y + 0.5) * TS]);
        g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.stroke({ width: 6, color: r.kind === "power" ? PAL.orange : PAL.cyan, alpha: 0.18 + 0.15 * Math.sin(this.time * 10) });
      }
      if (target) {
        this.brackets(g, target, PAL.red, 1.4);
        const f = footprint(MODULE_MAP[target.defId], target.rot);
        this.bugText.visible = true;
        this.bugText.text = "▲ " + (d.pulseFactor ? (t("factor." + d.pulseFactor) !== "factor." + d.pulseFactor ? t("factor." + d.pulseFactor) : t("blocked." + d.pulseFactor)) : "").toUpperCase();
        this.bugText.position.set(target.x * TS, (target.y + f.h) * TS + 4);
      } else this.bugText.visible = false;
    } else this.bugText.visible = false;
  }

  /** The tiles a fan or an air handler cools, with chevrons drifting the way the air goes. */
  private drawCooling(g: Graphics, m: { defId: string; x: number; y: number; rot: Rotation }, alpha: number, arrows = false) {
    const st = this.client.state, def = MODULE_MAP[m.defId], fp = footprint(def, m.rot), ring = def.extractionW > 0;
    for (const { x: tx, y: ty, k } of coolingTiles(m, st.facility.width, st.facility.height)) {
      if (ring && tx >= m.x && ty >= m.y && tx < m.x + fp.w && ty < m.y + fp.h) continue;
      g.rect(tx * TS + 2, ty * TS + 2, TS - 4, TS - 4).fill({ color: 0x7fc8ff, alpha: alpha * 1.4 * (0.35 + 0.65 * k) });
      if (arrows) {
        // an air handler draws the air in from every side
        let [fx, fy]: readonly number[] = DIRS[facing(m.rot)];
        if (ring) { const dx = m.x + fp.w / 2 - tx - 0.5, dy = m.y + fp.h / 2 - ty - 0.5, n = Math.hypot(dx, dy) || 1; fx = dx / n; fy = dy / n; }
        const px = -fy, py = fx;
        const q = ((this.time * 1.4) % 1) - 0.5, cx = (tx + 0.5 + fx * q) * TS, cy = (ty + 0.5 + fy * q) * TS, r = 7;
        g.moveTo(cx - fx * r + px * r, cy - fy * r + py * r).lineTo(cx, cy).lineTo(cx - fx * r - px * r, cy - fy * r - py * r).stroke({ width: 2.2, color: 0xffffff, alpha: 0.75 * (1 - Math.abs(q) * 1.6) });
      }
    }
  }

  private brackets(g: Graphics, m: ModuleInstance, color: number, alpha: number) {
    const f = footprint(MODULE_MAP[m.defId], m.rot);
    const x = m.x * TS - 2, y = m.y * TS - 2, w = f.w * TS + 4, h = f.h * TS + 4, L = 9;
    const pulse = 0.65 + 0.35 * Math.sin(this.time * 5);
    g.moveTo(x, y + L).lineTo(x, y).lineTo(x + L, y)
      .moveTo(x + w - L, y).lineTo(x + w, y).lineTo(x + w, y + L)
      .moveTo(x + w, y + h - L).lineTo(x + w, y + h).lineTo(x + w - L, y + h)
      .moveTo(x + L, y + h).lineTo(x, y + h).lineTo(x, y + h - L)
      .stroke({ width: 2, color, alpha: alpha * pulse });
  }

  private drawGhost() {
    const c = this.client, ui = c.ui, s = c.state;
    const l = this.layout();
    let mods: { defId: string; x: number; y: number; rot: Rotation }[] = [];
    if (ui.tool === "place" && ui.placeDef && this.hover) mods = [{ defId: ui.placeDef, x: this.hover.x, y: this.hover.y, rot: ui.rot }];
    else if (ui.tool === "stamp" && ui.stampBp && this.hover) {
      const bp = ui.stampBp === "clipboard" ? c.game.clipboard : s.blueprints.list.find((b) => b.id === ui.stampBp);
      if (bp) mods = bp.modules.map((m) => ({ defId: m.defId, x: this.hover!.x + m.dx, y: this.hover!.y + m.dy, rot: m.rot }));
    } else if (this.moveGhost) {
      const m = l.modules[this.moveGhost.id];
      if (m) mods = [{ defId: m.defId, x: this.moveGhost.x, y: this.moveGhost.y, rot: m.rot }];
    }
    const key = mods.map((m) => `${m.defId}${m.rot}`).join(",");
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      this.ghost.removeChildren().forEach((ch) => ch.destroy({ children: true }));
      for (const m of mods) this.ghost.addChild(this.cabinet(m.defId, m.rot).root);
    }
    this.ghost.visible = mods.length > 0;
    this.joinHint = null;
    if (!mods.length) return;
    const ignore = this.moveGhost ? new Set([this.moveGhost.id]) : null;
    let ok = true;
    mods.forEach((m, i) => {
      this.ghost.children[i]?.position.set(m.x * TS, m.y * TS);
      const issue = placementIssue(l, s.facility.width, s.facility.height, m.defId, m.x, m.y, m.rot, ignore);
      if (issue) ok = false;
      const def = MODULE_MAP[m.defId], f = footprint(def, m.rot);
      if (def.fanStrength) this.drawCooling(this.fxG, m, 0.2, true);
      const near = mods.length === 1 && !issue ? this.touching(l, m.defId, m.x, m.y, m.rot, this.moveGhost?.id ?? null) : null;
      if (near) {
        const lines = near.length > 1 ? [t("join.many", { x: near.join(" + ") })] : near.length ? [t("join.one", { x: near[0].length === 1 ? t("common.cluster", { x: near[0] }) : near[0] })] : [t("join.none"), t("join.none_hint")];
        if (def.plugs) lines.push(t(this.freeSocket(l, m) ? "join.socket_ok" : "join.socket_no"));
        if (def.reader) lines.push(t(this.freeChannel(l, m) ? "join.channel_free" : "join.channel_full"));
        this.joinHint = { lines, x: (m.x + f.w) * TS + 8, y: m.y * TS, left: m.x * TS - 8 };
      }
      this.fxG.rect(m.x * TS, m.y * TS, f.w * TS, f.h * TS).fill({ color: issue ? PAL.red : PAL.green, alpha: 0.2 }).stroke({ width: 2, color: issue ? PAL.red : PAL.green, alpha: 0.95 });
    });
    this.ghost.alpha = ok ? 0.85 : 0.45;
  }

  /** Brass nameplate on each cluster: letter, live output, and how close the tubes are to tripping. In Design Mode, what it still needs. */
  private drawBadges() {
    const s = this.client.state, cls = this.groups;
    const plan = s.design ? this.client.game.structuralClusters(s.design.draft, this.client.game.draftTopology()!) : null;
    while (this.badgeTexts.length < cls.length) {
      const tx = new Text({ text: "", resolution: 3, style: { fontFamily: "Chakra Petch, sans-serif", fontSize: 12, fontWeight: "700", fill: 0xf6e8c8 } });
      tx.anchor.set(0, 0.5);
      this.labels.addChild(tx);
      this.badgeTexts.push(tx);
    }
    this.badgeTexts.forEach((tx, i) => {
      const cl = cls[i];
      tx.visible = !!cl;
      if (!cl) return;
      const col = cl.color, live = plan ? undefined : s.facility.clusters.find((c) => c.id === cl.id), p = plan?.find((c) => c.id === cl.id);
      const ok = plan ? !!p?.ok : !!live?.valid;
      const out = this.example ? s.tasks.instances.reduce((a, k) => a + (k.clusterId === cl.id ? k.delivered : 0), 0) : live?.available ?? 0;
      const label = `${cl.label}   ${plan ? t("group." + (p?.issues[0] ?? "ok")) : !ok ? t("group." + (this.client.game.clusterHalt(cl.id) ?? "ok")) : fmtFlops(out, 2)}`;
      if (tx.text !== label) tx.text = label;
      const w = tx.width + 18, h = 19, x = cl.tag.x, y = cl.tag.y;
      const g = this.overlayG;
      g.roundRect(x + 1, y + 2, w, h, 4).fill({ color: 0x000000, alpha: 0.5 });
      g.roundRect(x, y, w, h, 4).fill({ color: 0x17110a, alpha: 0.94 }).stroke({ width: 1.2, color: ok ? col : PAL.orange, alpha: 0.95 });
      g.rect(x + 1.5, y + 3, 3, h - 6).fill(ok ? col : PAL.orange);
      const st = plan ? 0 : s.strain[cl.id] ?? 0;
      if (st > 1) g.rect(x, y + h + 1.5, w, 3).fill({ color: 0x000000, alpha: 0.6 }).rect(x, y + h + 1.5, (w * st) / 100, 3).fill(st > 80 ? PAL.red : st > 50 ? PAL.orange : PAL.amber);
      tx.position.set(x + 10, y + h / 2);
    });
  }

  private drawPopups() {
    this.popups = this.popups.filter((p) => {
      const k = (this.time - p.born) / 2.1;
      if (k >= 1) { p.text.destroy(); return false; }
      const pop = Math.min(1, k * 9), s = pop < 1 ? 0.5 + pop * 0.65 : 1.15 - Math.min(0.15, (k - 0.11) * 1.2);
      p.text.position.set(p.x, p.y - 44 * (1 - Math.pow(1 - k, 2)));
      p.text.scale.set(s / Math.max(0.85, Math.min(1.4, this.zoom)));
      p.text.alpha = k > 0.65 ? (1 - k) / 0.35 : 1;
      return true;
    });
  }

  /** The bug itself: spirals in on warm tubes until somebody swats it out of the air. */
  private drawMoth() {
    const g = this.mothG, s = this.client.state, moth = s.incidents.moth;
    g.clear();
    this.mothPos.visible = !!moth;
    if (!moth) return;
    const m = s.facility.live.modules[moth.moduleId];
    if (!m) return;
    const f = footprint(MODULE_MAP[m.defId], m.rot);
    const life = Math.min(1, (s.tick - moth.bornTick) / (moth.landTick - moth.bornTick));
    if (m.defId === "storage-array") { this.drawDeadDisk(g, m, life); return; }
    if (m.defId === "liquid-distributor") { this.drawLeak(g, m, life); return; }
    if (MODULE_MAP[m.defId].coherence) { this.drawDetuned(g, m, life); return; }
    if (MODULE_MAP[m.defId].memoryBytes && this.client.state.campaign.era === "personal") { this.drawCreep(g, m, life); return; }
    if (MODULE_MAP[m.defId].reader) { this.drawSlack(g, (m.x + f.w / 2) * TS, (m.y + f.h / 2) * TS, life); return; }
    const a = this.time * 1.5 + moth.bornTick;
    const r = 150 * (1 - life) + 14, wob = Math.sin(this.time * 5.3) * 9 + Math.sin(this.time * 3.1) * 7;
    const tx = (m.x + f.w / 2) * TS + Math.cos(a) * (r + wob), ty = (m.y + f.h / 2) * TS + Math.sin(a * 1.17) * (r * 0.72 + wob);
    const p = this.mothPos, e = Math.hypot(tx - p.x, ty - p.y) > 260 ? 1 : 0.14;
    const dir = Math.atan2(ty - p.y, tx - p.x);
    p.x += (tx - p.x) * e; p.y += (ty - p.y) * e;
    const flap = 0.35 + 0.65 * Math.abs(Math.sin(this.time * 24));
    g.ellipse(p.x + 5, p.y + 15, 7 * flap, 3).fill({ color: 0x000000, alpha: 0.35 });
    const cs = Math.cos(dir + Math.PI / 2), sn = Math.sin(dir + Math.PI / 2);
    const at = (x: number, y: number): [number, number] => [p.x + x * cs - y * sn, p.y + x * sn + y * cs];
    for (const side of [-1, 1]) {
      const w = side * flap;
      g.poly([...at(0, -3), ...at(12 * w, -8), ...at(13 * w, 1), ...at(3 * w, 4)]).fill(0xd9c6a0).stroke({ width: 0.8, color: 0x5a4628 });
      g.poly([...at(0, 1), ...at(9 * w, 3), ...at(6 * w, 10), ...at(0, 6)]).fill(0xb79f76).stroke({ width: 0.8, color: 0x5a4628 });
      g.circle(...at(8 * w, -3), 1.5).fill(0x4a3420);
    }
    g.moveTo(...at(0, -6)).lineTo(...at(0, 7)).stroke({ width: 3, color: 0x6a5232, cap: "round" });
    const ring = 20 + Math.sin(this.time * 4) * 3;
    g.circle(p.x, p.y, ring).stroke({ width: 1.6, color: PAL.violet, alpha: 0.75 });
  }

  /** Two notes that should be one: the ring the chip was tuned to, and the one it is drifting to. */
  private drawDetuned(g: Graphics, m: ModuleInstance, life: number) {
    const x = (m.x + 0.5) * TS, y = (m.y + 0.5) * TS, p = this.mothPos, off = 2 + life * 9, a0 = -Math.PI / 2;
    p.x = x; p.y = y;
    g.circle(x, y, 27).fill({ color: 0x0a0716, alpha: 0.45 });
    for (const [r, wave, color] of [[24, 0, 0xcbb6ff], [24 + off * Math.sin(this.time * 2.1), 2.6, 0xffb06a]] as const) { for (let k = 0; k <= 48; k++) { const an = (k / 48) * Math.PI * 2, q = r + Math.sin(an * 8 + this.time * (wave ? 9 : 5)) * (1.2 + wave * life); if (k) g.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); else g.moveTo(x + Math.cos(an) * q, y + Math.sin(an) * q); } g.stroke({ width: 2, color, alpha: 0.95 }); }
    g.moveTo(x + Math.cos(a0) * 38, y + Math.sin(a0) * 38).arc(x, y, 38, a0, a0 + Math.PI * 2 * (1 - life)).stroke({ width: 2.6, color: life > 0.65 && Math.sin(this.time * 16) > 0 ? 0xff5a70 : 0xffd98a });
  }

  /** Coolant spraying from a joint, a puddle that grows, and a gauge that runs out. */
  private drawLeak(g: Graphics, m: ModuleInstance, life: number) {
    const x = (m.x + 0.5) * TS, y = (m.y + 0.5) * TS, p = this.mothPos, r = 8 + life * 26;
    p.x = x; p.y = y;
    g.ellipse(x + 6, y + 14, r * 1.25, r * 0.7).fill({ color: 0x1fa694, alpha: 0.5 });
    g.ellipse(x + 2, y + 11, r * 0.7, r * 0.3).fill({ color: 0xc9fff4, alpha: 0.35 });
    for (let i = 0; i < 16; i++) {
      const k = (this.time * 1.7 + i * 0.137) % 1, an = -2.5 + (i % 7) * 0.31, d = k * (20 + (i % 4) * 7);
      g.circle(x + 11 + Math.cos(an) * d, y - 11 + Math.sin(an) * d + k * k * 26, 2 - k * 1.2).fill({ color: i % 3 ? 0x8ffbea : 0xffffff, alpha: 0.95 - k * 0.7 });
    }
    const left = 1 - life, a0 = -Math.PI / 2, red = Math.sin(this.time * (5 + life * 14)) > 0;
    g.circle(x, y, 24).stroke({ width: 4, color: 0x061010, alpha: 0.8 });
    g.moveTo(x + Math.cos(a0) * 24, y + Math.sin(a0) * 24).arc(x, y, 24, a0, a0 + Math.PI * 2 * left).stroke({ width: 3, color: left < 0.35 && red ? 0xff5a48 : 0x3fe6cc });
  }

  /** A drive with a red light, half out of its bay, waiting for a hand. */
  private drawDeadDisk(g: Graphics, m: ModuleInstance, life: number) {
    const f = footprint(MODULE_MAP[m.defId], m.rot), x = (m.x + f.w / 2) * TS, y = (m.y + f.h / 2) * TS - 6, out = 3 + Math.min(1, life * 6) * 8, p = this.mothPos, blink = Math.sin(this.time * (6 + life * 14)) > 0;
    p.x = x; p.y = y;
    g.roundRect(x - 9, y - 9, 18, 22, 1.5).fill({ color: 0x000000, alpha: 0.7 });
    g.roundRect(x - 9 + out * 0.5, y - 11 - out * 0.4, 18, 22, 1.5).fill(0x4a4460).stroke({ width: 1, color: 0xc9c2dc });
    for (let i = 0; i < 4; i++) g.rect(x - 6 + out * 0.5, y - 4 - out * 0.4 + i * 3, 12, 1.4).fill(0x0b0a10);
    g.circle(x + out * 0.5, y - 7.6 - out * 0.4, 1.9).fill(blink ? 0xff4a38 : 0x5a1410); if (blink) g.circle(x + out * 0.5, y - 7.6 - out * 0.4, 6).fill({ color: 0xff4a38, alpha: 0.35 });
    g.circle(x, y, 27 + Math.sin(this.time * 4) * 3).stroke({ width: 1.8, color: life > 0.65 ? PAL.red : PAL.amber, alpha: 0.9 });
  }

  /** One of the memory chips works its way out of the socket, a little further with every warm-up. */
  private drawCreep(g: Graphics, m: ModuleInstance, life: number) {
    const f = footprint(MODULE_MAP[m.defId], m.rot), x = (m.x + f.w / 2) * TS, y = (m.y + f.h / 2) * TS, up = 4 + life * 15, wob = Math.sin(this.time * (7 + life * 12)) * (1 + life * 2.4), p = this.mothPos;
    p.x = x; p.y = y;
    g.roundRect(x - 13, y - 7, 26, 15, 1.5).fill({ color: 0x000000, alpha: 0.5 });
    for (let i = 0; i < 6; i++) g.moveTo(x - 10 + i * 4 + wob * 0.4, y - 7 - up * 0.5).lineTo(x - 10 + i * 4, y - 3).moveTo(x - 10 + i * 4 + wob * 0.4, y + 6 - up).lineTo(x - 10 + i * 4, y + 7);
    g.stroke({ width: 1.5, color: 0xdfe5e6 });
    g.roundRect(x - 14 + wob, y - 9 - up, 28, 16, 1.6).fill(0x16191b).stroke({ width: 1, color: 0x5a6469 });
    g.rect(x - 11 + wob, y - 6.4 - up, 9, 1.4).fill({ color: 0xffffff, alpha: 0.35 }); g.circle(x - 13.4 + wob, y - 1 - up, 1.8).fill(0x050607);
    g.circle(x, y - up * 0.4, 29 + Math.sin(this.time * 4) * 3).stroke({ width: 1.8, color: life > 0.65 ? PAL.red : PAL.amber, alpha: 0.9 });
  }

  /** A loop of tape that has come off its reel: it whips about, wider and wider, until it snaps. */
  private drawSlack(g: Graphics, x: number, y: number, life: number) {
    const size = 16 + life * 26, t0 = this.time * (5 + life * 7), p = this.mothPos;
    p.x = x; p.y = y;
    for (const [dy, w, color, alpha] of [[3, 4.6, 0x000000, 0.35], [0, 3.6, 0x4a2c1c, 1], [-0.7, 1, 0xc58d66, 0.9]] as const) {
      for (let i = 0; i <= 44; i++) {
        const k = i / 44, an = k * Math.PI * 4 - 1.2, r = size * (0.45 + 0.55 * Math.sin(k * Math.PI)) * (1 + 0.16 * Math.sin(t0 + k * 11));
        const px = x + Math.cos(an + Math.sin(t0 * 0.4) * 0.4) * r, py = y - 4 + Math.sin(an) * r * 0.62 + Math.sin(t0 + k * 7) * 3 + dy;
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.stroke({ width: w, color, alpha, cap: "round", join: "round" });
    }
    const ring = 30 + Math.sin(this.time * 4) * 3;
    g.circle(x, y, ring + 4).stroke({ width: 1.8, color: life > 0.65 ? PAL.red : PAL.amber, alpha: 0.85 });
  }

  private drawTooltip() {
    const c = this.client, s = c.state;
    const id = this.hoverModule;
    const busyHand = this.drag || c.ui.tool === "place" || c.ui.tool === "stamp";
    if (this.joinHint) { this.showTip(this.joinHint.lines, this.joinHint.x, this.joinHint.y, this.joinHint.left); return; }
    if (!id && !busyHand && c.ui.heatmap && this.hover) {
      const h = this.hover, temp = s.facility.temps[h.y * s.facility.width + h.x];
      this.showTip([`${temp.toFixed(1)}°C`, t("heat." + heatZones(c.game.era.heat)[heatZone(temp, c.game.era.heat)].key)], (h.x + 1) * TS + 6, h.y * TS, h.x * TS - 6);
      return;
    }
    if (!id || busyHand) { this.tooltip.visible = false; return; }
    const l = this.layout();
    const m = l.modules[id];
    if (!m) { this.tooltip.visible = false; return; }
    const rt = s.facility.runtime[id];
    const lm = s.facility.live.modules[id];
    const lines = [modName(m.defId).toUpperCase()];
    if (lm && rt) {
      lines.push(`${t("status." + lm.status)} · ${rt.tempC.toFixed(1)}°C`);
      if (rt.deliveredW > 0) lines.push(`${Math.round(rt.deliveredW)} W · ${t("limit." + rt.limit)}`);
      const own = this.groups.find((c) => c.mods.includes(id));
      if (own) lines.push(t("insp.cluster", { x: own.label }));
      const kind = MODULE_MAP[m.defId];
      const io = readerState(c.game, id);
      if (io && kind.reader) lines.push(t("feed." + io.now) + (io.sec > 0 && io.now !== "ready" ? " · " + t("feed.sec", { n: Math.ceil(io.sec) }) : ""));
      if (kind.fanStrength) lines.push(t(kind.extractionW ? "tip.air" : "tip.fan"));
    } else lines.push(t("canvas.draft"));
    const f = footprint(MODULE_MAP[m.defId], m.rot);
    this.showTip(lines, (m.x + f.w) * TS + 6, m.y * TS, m.x * TS - 6);
  }

  /** Places the readout at `x`, or ending at `left` where it would leave the hall. */
  private showTip(lines: string[], x: number, y: number, left: number) {
    const fac = this.client.state.facility;
    this.tooltipText.text = lines.join("\n");
    const w = this.tooltipText.width + 16, h = this.tooltipText.height + 12, k = 1 / Math.max(0.8, this.zoom);
    this.tooltipBg.clear().roundRect(0, 0, w, h, 4).fill({ color: 0x0b0a08, alpha: 0.97 }).stroke({ width: 1, color: PAL.brass, alpha: 0.8 });
    this.tooltip.position.set(x + w * k > fac.width * TS + EDGE ? left - w * k : x, Math.min(y, fac.height * TS + EDGE - h * k));
    this.tooltip.scale.set(k);
    this.tooltip.visible = true;
  }
}
