import { audio, type AudioVolumes, type Cue } from "../audio/audio";
import { getLang, setLang, t, type Lang, modName, taskName, resName } from "../i18n";
import { BALANCE, MODULE_MAP } from "../sim/content";
import { fmtCash } from "../sim/format";
import { Game, newGameState, type Result } from "../sim/sim";
import { startSolidEra, solidGame } from "../sim/era";
import { restore } from "../sim/programs";
import type { EraId, GameState, Library, RoutineId, Rotation, SimEvent } from "../sim/types";
import { tutorialHold, type Hold } from "../sim/tutorial";
import { FEATURES, unlocked, type Feature } from "./unlocks";
import { AUTOSAVE_SLOTS, decodeSave, encodeSave, latestAutosave, nextAutosaveSlot, readSlot, slotMeta, writeSlot } from "./save";

export type Workspace = "programs" | "overview" | "operations" | "research" | "wiki" | "museum" | "achievements" | "settings";
export type PanelId = "control" | "telemetry" | "inspector";
export type Tool = "select" | "place" | "power" | "data" | "delete" | "stamp";
export type Selection = { kind: "module"; id: string } | { kind: "cluster"; id: string } | null;

export interface Settings {
  lang: Lang;
  reducedEffects: boolean;
  volumes: AudioVolumes;
  pinned: PanelId[]; // dock panels that stay open when another one opens
}

export interface Toast { id: number; kind: "info" | "good" | "warn" | "bad" | "research" | "achievement"; title: string; body?: string; at: number }

export interface UiState {
  workspace: Workspace;
  tool: Tool;
  placeDef: string | null;
  placeInv: string | null;
  stampBp: string | null;
  rot: Rotation;
  selection: Selection;
  areaSel: string[];
  cableFrom: string | null;
  heatmap: boolean;
  panel: PanelId | null; // the open dock panel
  panelBack: PanelId | null; // what to reopen when the selection is cleared
  telemetryDetail: boolean;
  trayTab: "catalog" | "inventory" | "blueprints";
  tier: EraId | null; // the only hardware tier shown in Design Mode; null shows all
  wikiPage: string;
  researchSel: string | null;
  researchEra: EraId | null; // the tree on show, when it is not the present one // the project shown in the dock on the Research page
  fresh: Feature[]; // unlocked but not looked at yet
  toasts: Toast[];
  applyOpen: boolean;
  revealOpen: boolean;
  program: RoutineId | null; // on show on the Programs page
  drumUndo: Library["cards"][];
  drumWon: RoutineId | null; // just reached its best, for the ring of light
  tutorialHidden: boolean;
  consoleOpen: boolean;
  logOpen: boolean;
  infoTag: string | null;
  flash: { text: string; at: number; ok?: boolean } | null;
  benchView: string | null; // runId of a result to show
  infoLens: string | null;
}

const SETTINGS_KEY = "overclock.settings";
const TPS = 10;

function loadSettings(): Settings {
  const def: Settings = { lang: navigator.language?.startsWith("ro") ? "ro" : "en", reducedEffects: false, pinned: [], volumes: { master: 0.8, music: 0.45, ui: 0.7, machinery: 0.5, alerts: 0.7 } };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) { const s = JSON.parse(raw); return { ...def, ...s, volumes: { ...def.volumes, ...(s.volumes ?? {}) } }; }
  } catch { /* defaults */ }
  return def;
}

const WORKSPACE_FEATURE: Partial<Record<Workspace, Feature>> = { operations: "operations", research: "research", museum: "museum", achievements: "achievements", programs: "programs" };
/** Unlocks worth a toast. The rest are introduced by the memo of the step they belong to. */
const ANNOUNCED: Feature[] = ["telemetry", "catalog", "pulse", "achievements", "museum", "programs"];

const EVENT_CUES: Record<string, Cue> = {
  TASK_ACCEPTED: "taskAccept", TASK_COMPLETED: "taskComplete", TASK_PHASE_COMPLETED: "phaseComplete", TASK_FAILED: "benchmarkFail",
  RESEARCH_COMPLETED: "researchComplete", RESEARCH_STARTED: "relay", MODULE_SHUTDOWN: "shutdown", THERMAL_WARNING_ENTERED: "warning", THERMAL_CRITICAL: "critical",
  BENCHMARK_STARTED: "benchmarkStart", BENCHMARK_COMPLETED: "benchmarkPass", BENCHMARK_FAILED: "benchmarkFail", ACHIEVEMENT_UNLOCKED: "achievement",
  DESIGN_APPLIED: "apply", DIAGNOSTIC_PULSE: "pulse", BOOST_ENGAGED: "boost", YEAR_CHANGED: "yearChange", ERA_ENDED: "transistorReveal",
  PROLOGUE_COMPLETE: "taskComplete", BLUEPRINT_SAVED: "phaseComplete", TASK_DEADLINE_AT_RISK: "warning", SERVICE_WINDOW: "cash", RECOVERY_LOAN: "warning",
  TELEGRAM_ARRIVED: "taskAccept", DIRECTIVE_DONE: "taskComplete", DIRECTIVE_FAILED: "benchmarkFail", TUBE_BLOWN: "shutdown", MOTH_SPOTTED: "pulse", MOTH_CAUGHT: "phaseComplete", MOTH_LANDED: "shutdown", SURPLUS_BOUGHT: "cash", STRAIN_HINT: "warning",
  TUTORIAL_STEP_COMPLETED: "relay", MODULE_UNLOCKED: "researchComplete", PROGRAM_ADDED: "relay", PROGRAM_FASTER: "phaseComplete", PROGRAM_PERFECT: "taskComplete", ERA_STARTED: "yearChange",
};

/** Formats event params into readable values for the log/toasts. */
export function eventParams(p: Record<string, string | number> = {}): Record<string, string | number> {
  const out: Record<string, string | number> = { ...p };
  if (typeof p.task === "string") out.task = taskName(p.task);
  if (typeof p.research === "string") out.research = resName(p.research);
  if (typeof p.module === "string") out.module = modName(p.module);
  if (typeof p.routine === "string") out.routine = t("prg." + p.routine);
  if (typeof p.benchmark === "string") out.benchmark = t("bench." + p.benchmark);
  for (const k of ["payout", "pay", "cost", "fee", "amount"]) if (typeof p[k] === "number") out[k] = fmtCash(p[k] as number, getLang());
  if (typeof p.directive === "string") out.directive = t("wire." + p.directive + ".title");
  if (typeof p.id === "string" && p.id.indexOf("module-") !== 0) out.id = t("achn." + p.id);
  return out;
}

export class GameClient {
  game: Game;
  ui: UiState;
  settings: Settings;
  paused = true; // until the title screen starts a game
  speed = 1;
  hold: Hold | null = null; // the tutorial stopped the clock until the player acts
  private listeners = new Set<() => void>();
  private version = 0;
  private acc = 0;
  private last = 0;
  private lastNotify = 0;
  private lastAutosave = 0;
  private toastSeq = 1;
  private raf = 0;
  private createdAtIso = new Date().toISOString();
  playSeconds = 0;
  eventHooks = new Set<(e: SimEvent) => void>();
  private known = new Set<Feature>();

  constructor() {
    this.settings = loadSettings();
    setLang(this.settings.lang);
    this.game = new Game(newGameState(this.seed()));
    this.ui = this.freshUi();
    this.rememberUnlocks();
  }

  private seed() { return "overclock-" + Math.floor(Math.random() * 1e9).toString(36); }

  private freshUi(): UiState {
    return {
      workspace: "overview", tool: "select", placeDef: null, placeInv: null, stampBp: null, rot: 0, selection: null, areaSel: [], cableFrom: null,
      heatmap: false, panel: "control", panelBack: null, telemetryDetail: false, trayTab: "catalog", tier: null, wikiPage: "guide:loop", researchSel: null, researchEra: null, fresh: [], toasts: [], applyOpen: false, revealOpen: false, program: null, drumUndo: [], drumWon: null,
      tutorialHidden: false, consoleOpen: false, logOpen: false, infoTag: null, flash: null, benchView: null, infoLens: null,
    };
  }

  get state(): GameState { return this.game.state; }

  // ---- store ----
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = () => this.version;
  notify() { this.version++; for (const l of this.listeners) l(); }

  // ---- loop ----
  start() {
    this.last = performance.now();
    const frame = (now: number) => {
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min(1000, now - this.last);
      this.last = now;
      this.checkHold();
      if (!this.paused && !this.hold && !this.ui.revealOpen) {
        this.acc += dt * this.speed;
        let n = 0;
        while (this.acc >= 100 && n < 20) { this.game.step(1); this.acc -= 100; n++; this.playSeconds += 0.1 / this.speed; if (tutorialHold(this.game)) break; }
        if (n >= 20) this.acc = 0;
        if (n) this.handleEvents();
      }
      if (now - this.lastNotify > 160) {
        this.lastNotify = now;
        if (this.paused || this.hold) { this.game.settle(); this.handleEvents(); }
        this.pruneToasts(); this.notify(); this.feedAudio();
      }
      if (now - this.lastAutosave > 60000) { this.lastAutosave = now; if (this.state.prologue.phase === "done") void this.autosave(); }
    };
    this.raf = requestAnimationFrame(frame);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { audio.suspend(); if (this.state.prologue.phase === "done") void this.autosave(); }
      else { audio.resume(); this.last = performance.now(); }
    });
  }

  stop() { cancelAnimationFrame(this.raf); }

  private checkHold() {
    const hold = tutorialHold(this.game);
    if (hold === this.hold) return;
    this.hold = hold;
    if (hold) {
      // the memo has to be readable, and Controls open, or the player would face a frozen game without a reason
      this.ui.tutorialHidden = false;
      if (hold === "boost" || hold === "reboost") this.ui.panel = "control";
      this.acc = 0;
      audio.play("warning");
    }
    this.notify();
  }

  private feedAudio() {
    const f = this.state.facility;
    const mods = Object.keys(f.live.modules).length;
    let maxT = 0;
    for (const r of Object.values(f.runtime)) maxT = Math.max(maxT, r.tempC);
    const load = f.supplyW > 0 ? f.deliveredW / f.supplyW : 0;
    const still = this.paused || !!this.hold;
    audio.setMachinery(still ? 0 : load, Math.max(0, Math.min(1, (maxT - 30) / 60)), still ? 0 : mods);
  }

  handleEvents() {
    const evs = this.game.drainEvents();
    for (const e of evs) {
      for (const h of this.eventHooks) h(e);
      const cue = EVENT_CUES[e.kind];
      if (cue) audio.play(cue);
      const p = eventParams(e.params);
      switch (e.kind) {
        case "TASK_COMPLETED": this.toast("good", t("ev.TASK_COMPLETED", p)); break;
        case "TASK_FAILED": this.toast("bad", t("ev.TASK_FAILED", p)); break;
        case "RESEARCH_COMPLETED": this.toast("research", t("ev.RESEARCH_COMPLETED", p)); break;
        case "MODULE_SHUTDOWN": this.toast("bad", t("ev.MODULE_SHUTDOWN", p)); break;
        case "THERMAL_CRITICAL": this.toast("warn", t("ev.THERMAL_CRITICAL", p)); break;
        case "BENCHMARK_COMPLETED": case "BENCHMARK_FAILED": this.ui.benchView = String(e.params?.runId ?? ""); break;
        case "ACHIEVEMENT_UNLOCKED": this.toast("achievement", t("ach.unlocked"), t("achn." + e.params!.id)); break;
        case "TUBE_BLOWN": this.toast("bad", t("ev.TUBE_BLOWN", p)); break;
        case "MOTH_SPOTTED": this.toast("research", t("toast.moth")); break;
        case "MOTH_CAUGHT": case "DIRECTIVE_DONE": this.toast("good", t("ev." + e.kind, p)); break;
        case "DIRECTIVE_FAILED": this.toast("warn", t("ev.DIRECTIVE_FAILED", p)); break;
        case "STRAIN_HINT": this.toast("info", t("toast.strain")); break;
        case "RECOVERY_LOAN": this.toast("warn", t("ev.RECOVERY_LOAN", p)); break;
        case "ERA_ENDED": this.ui.revealOpen = true; audio.setEra("transistor"); void this.autosave(); break;
        case "PROGRAM_PERFECT": this.ui.drumWon = e.params!.routine as RoutineId; this.toast("good", t("ev.PROGRAM_PERFECT", p)); break;
        case "AUTOSAVE_REQUESTED": void this.autosave(); break;
        case "DIAGNOSTIC_PULSE": this.toast("info", e.params?.factor === "none" ? t("toast.pulse_none") : t("toast.pulse", { f: t("factor." + e.params?.factor) !== "factor." + e.params?.factor ? t("factor." + e.params?.factor) : t("blocked." + e.params?.factor) })); break;
        case "TUTORIAL_STEP_COMPLETED": this.announceUnlocks(); break;
      }
    }
  }

  has(f: Feature) { return unlocked(this.game, f); }
  private rememberUnlocks() { this.known = new Set(FEATURES.filter((f) => this.has(f))); }

  private announceUnlocks() {
    const now = FEATURES.filter((f) => this.has(f) && !this.known.has(f));
    if (!now.length) return;
    this.rememberUnlocks();
    this.ui.fresh.push(...now);
    if (now.includes("control")) this.ui.panel = "control";
    const names = now.filter((f) => ANNOUNCED.includes(f)).map((f) => t("unlock." + f));
    if (names.length) this.toast("info", t("unlock.toast", { x: names.join(", ") }));
  }

  private seen(f: Feature | undefined) { if (f) this.ui.fresh = this.ui.fresh.filter((x) => x !== f); }

  /** Only what needs a reaction or a cheer. Everything else is in the event line. */
  toast(kind: Toast["kind"], title: string, body?: string) {
    const twin = this.ui.toasts.find((x) => x.title === title && x.body === body);
    if (twin) { twin.at = performance.now(); return; }
    this.ui.toasts.push({ id: this.toastSeq++, kind, title, body, at: performance.now() });
    if (this.ui.toasts.length > 2) this.ui.toasts.shift();
  }

  private pruneToasts() {
    const now = performance.now();
    this.ui.toasts = this.ui.toasts.filter((x) => now - x.at < (x.kind === "achievement" ? 6000 : 4500));
    if (this.ui.flash && now - this.ui.flash.at > 2200) this.ui.flash = null;
  }

  flash(text: string, ok = false) { this.ui.flash = { text, at: performance.now(), ok }; }

  /** Runs a command, handles events, reports rejections, and refreshes UI. */
  cmd(r: Result, okCue?: Cue): boolean {
    if (!r.ok && (r.reason === "nothing-to-route" || r.reason === "no-change")) {
      this.flash(t("reason." + r.reason), true);
    } else if (!r.ok) {
      audio.play("reject");
      const key = "reason." + r.reason;
      const txt = t(key);
      this.flash(txt === key ? t("reason.unknown") + ` (${r.reason})` : txt);
    } else if (okCue) audio.play(okCue);
    this.handleEvents();
    this.notify();
    return r.ok;
  }

  // ---- time ----
  setPaused(p: boolean) { this.paused = p; if (!p) this.explainHold(); audio.play("click"); this.notify(); }
  setSpeed(s: number) { this.speed = s; this.paused = false; this.explainHold(); audio.play("click"); this.notify(); }
  private explainHold() { if (this.hold) this.flash(t("tut.hold.flash"), true); }

  // ---- workspace & tools ----
  setWorkspace(w: Workspace) {
    const need = WORKSPACE_FEATURE[w];
    if (need && !this.has(need)) return;
    if (this.ui.workspace === w) w = "overview";
    this.seen(need);
    this.ui.workspace = w;
    audio.play("click");
    this.notify();
  }

  openWiki(page: string) {
    this.ui.wikiPage = page;
    this.ui.infoTag = null;
    this.ui.infoLens = null;
    this.ui.workspace = "wiki";
    audio.play("click");
    this.notify();
  }

  /** Changes the drum, and remembers how it was. */
  changeDrum(fn: () => Result, cue: Cue) {
    const before = structuredClone(this.state.library.cards);
    if (!this.cmd(fn(), cue)) return;
    if (JSON.stringify(before) !== JSON.stringify(this.state.library.cards)) this.ui.drumUndo = [...this.ui.drumUndo.slice(-30), before];
    this.notify();
  }
  undoDrum() {
    const last = this.ui.drumUndo.pop();
    // programs written since then keep their cards
    if (last && Object.keys(last).length === Object.keys(this.state.library.cards).length) this.cmd(restore(this.game, last), "click");
    this.notify();
  }

  get draftChanged(): boolean {
    const p = this.state.design ? this.game.previewApply() : null;
    return !!p && p.added.length + p.removed.length + p.moved.length + p.routesChanged > 0;
  }

  /** B enters Design Mode, and leaves it again while the draft is untouched. */
  toggleDesign() {
    if (this.state.prologue.phase !== "done") return;
    const back = this.ui.workspace !== "overview";
    this.ui.workspace = "overview";
    if (!this.state.design) { this.select(null); this.cmd(this.game.enterDesign(), "relay"); }
    else if (!back) {
      if (this.draftChanged) this.flash(t("build.unsaved"));
      else this.leaveDesign();
    }
    this.notify();
  }

  leaveDesign() {
    this.ui.areaSel = [];
    this.ui.selection = null;
    this.cmd(this.game.cancelDesign(), "remove");
    this.setTool("select");
  }

  setTool(tool: Tool) {
    this.ui.tool = tool;
    this.ui.cableFrom = null;
    if (tool !== "place") { this.ui.placeDef = null; this.ui.placeInv = null; }
    if (tool !== "stamp") this.ui.stampBp = null;
    audio.play("click");
    this.notify();
  }

  pickModule(defId: string, invUid: string | null = null) {
    if (!this.state.design) this.game.enterDesign();
    this.ui.workspace = "overview";
    this.ui.tool = "place";
    this.ui.placeDef = defId;
    this.ui.placeInv = invUid;
    this.ui.stampBp = null;
    this.ui.cableFrom = null;
    if (MODULE_MAP[defId].category !== "cooling") this.ui.rot = 0;
    audio.play("click");
    this.notify();
  }

  pickBlueprint(id: string) {
    if (!this.state.design) this.game.enterDesign();
    this.ui.tool = "stamp";
    this.ui.stampBp = id;
    this.ui.placeDef = null;
    audio.play("click");
    this.notify();
  }

  rotate(dir: 1 | -1) {
    if (this.ui.tool === "place") {
      this.ui.rot = ((((this.ui.rot + dir * 90) % 360) + 360) % 360) as Rotation;
      audio.play("click");
      this.notify();
    } else if (this.ui.selection?.kind === "module" && this.state.design?.draft.modules[this.ui.selection.id]) {
      this.cmd(this.game.rotateModule(this.ui.selection.id, dir), "place");
    }
  }

  select(sel: Selection) {
    this.ui.selection = sel;
    // the inspector opens for whatever is selected and gives its place back afterwards
    if (!this.state.design && !this.settings.pinned.includes("inspector")) {
      if (sel && this.ui.panel !== "inspector") { this.ui.panelBack = this.ui.panel; this.ui.panel = "inspector"; }
      else if (!sel && this.ui.panel === "inspector") this.ui.panel = this.ui.panelBack ?? "control";
    }
    this.notify();
  }

  togglePanel(id: PanelId) {
    const pinned = this.settings.pinned.includes(id);
    if (pinned) this.updateSettings({ pinned: this.settings.pinned.filter((x) => x !== id) });
    this.ui.panel = pinned || this.ui.panel === id ? (this.ui.panel === id ? null : this.ui.panel) : id;
    this.seen(id);
    audio.play("click");
    this.notify();
  }

  pinPanel(id: PanelId) {
    const on = this.settings.pinned.includes(id);
    if (on) this.ui.panel = id;
    this.updateSettings({ pinned: on ? this.settings.pinned.filter((x) => x !== id) : [...this.settings.pinned, id] });
  }

  toggleHeatmap() { if (!this.has("heat")) return; this.seen("heat"); this.ui.heatmap = !this.ui.heatmap; audio.play("click"); this.notify(); }

  // ---- settings ----
  updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch, volumes: { ...this.settings.volumes, ...(patch.volumes ?? {}) } };
    if (patch.lang) setLang(patch.lang);
    audio.setVolumes(this.settings.volumes);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
    this.notify();
  }

  // ---- saves ----
  async save(slot: string) {
    const env = await encodeSave(this.state, slot, this.createdAtIso, this.playSeconds);
    return writeSlot(slot, env);
  }

  async autosave() {
    await this.save(nextAutosaveSlot());
  }

  async loadSlot(slot: string): Promise<string | null> {
    const raw = readSlot(slot);
    if (!raw) return "empty";
    return this.loadRaw(raw);
  }

  async loadRaw(raw: string): Promise<string | null> {
    try {
      const res = await decodeSave(raw);
      this.game = new Game(res.payload.gameState);
      this.createdAtIso = res.payload.createdAtIso;
      this.playSeconds = res.payload.localStats?.playSeconds ?? 0;
      this.ui = this.freshUi();
      this.rememberUnlocks();
      audio.setEra(this.state.campaign.revealed || this.state.campaign.era !== "tube" ? "transistor" : "tube");
      this.paused = false;
      this.toast("good", t("settings.imported", { v: res.fromVersion, m: res.migrated ? t("settings.migrated") : "" }));
      this.notify();
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }

  async exportSave(): Promise<string> {
    const env = await encodeSave(this.state, "export", this.createdAtIso, this.playSeconds);
    return JSON.stringify(env, null, 0);
  }

  /** From the reveal into the next decade, in the same hall. */
  nextEra() {
    if (!startSolidEra(this.game).ok) return;
    this.ui = { ...this.freshUi(), panel: this.ui.panel };
    this.paused = false;
    this.speed = 1;
    this.rememberUnlocks();
    this.handleEvents();
    this.notify();
  }

  /** A new company that starts with a tube machine in 1949. */
  newSolidGame(name: string) {
    this.newGame();
    this.game = solidGame(this.seed(), name);
    this.rememberUnlocks();
    this.handleEvents();
    audio.setEra("transistor");
    this.notify();
  }

  newGame(skip = false) {
    this.game = new Game(newGameState(this.seed()));
    this.ui = this.freshUi();
    this.createdAtIso = new Date().toISOString();
    this.playSeconds = 0;
    this.paused = false;
    this.speed = 1;
    audio.setEra("tube");
    if (skip) this.game.skipTutorial();
    this.rememberUnlocks();
    this.handleEvents();
    this.notify();
  }

  async continueLatest(): Promise<boolean> {
    const metas = ["manual", ...AUTOSAVE_SLOTS].map(slotMeta).filter((m) => !!m).sort((a, b) => (a!.savedAtIso < b!.savedAtIso ? 1 : -1));
    const slot = metas[0]?.slotId ?? latestAutosave();
    if (!slot) return false;
    const err = await this.loadSlot(slot);
    return !err;
  }

  hasAnySave(): boolean { return AUTOSAVE_SLOTS.some((s) => !!readSlot(s)) || !!readSlot("manual"); }

  playtestReport(): string {
    const s = this.state;
    return JSON.stringify({
      kind: "overclock-playtest-report", contentVersion: s.contentVersion, tick: s.tick, playSeconds: Math.round(this.playSeconds), year: s.campaign.year,
      revealed: s.campaign.revealed, tasksCompleted: s.tasks.completedCount, research: Object.entries(s.research.status).filter(([, v]) => v === "completed").map(([k]) => k),
      benchmarks: Object.values(s.benchmarks.best).map((b) => ({ id: b.benchmarkId, passed: b.passed, avg: Math.round(b.avgFlops), maxT: Math.round(b.maxTempC) })),
      stats: s.stats, tutorial: s.tutorial, cash: Math.round(s.economy.cash), modules: Object.keys(s.facility.live.modules).length,
    }, null, 2);
  }

  debug(cmd: string): string {
    const [a, b] = cmd.trim().split(/\s+/);
    if (a === "time") { this.speed = Math.max(1, Math.min(100, Number(b) || 1)); return "speed " + this.speed; }
    if (a === "pause") { this.paused = true; return "paused"; }
    const out = this.game.debug(cmd);
    this.handleEvents();
    this.notify();
    return out;
  }
}

export const TICKS_PER_SEC = TPS;
export { BALANCE };
