import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { buildExample, EXAMPLES, pageExample, readExample, SETTLE, type Example as Spec, type ExampleId, type Readout, type Reading } from "../app/examples";
import type { UiState } from "../app/client";
import { getLang, t } from "../i18n";
import { EXAMPLE_TEXT } from "../i18n/examples";
import { GridView, type ViewSource } from "../render/GridView";
import { heatZone, ZONE_COLORS } from "../render/heat";
import { fmtBytes, fmtFlops, fmtPct, fmtW } from "../sim/format";
import type { Game } from "../sim/sim";
import { useClient } from "./hooks";

/** Halls that were already run, so going back to a case shows it at once. */
interface Run { game: Game; ticks: number }
const runs = new Map<string, Run>();
const runOf = (id: ExampleId, v: string) => {
  const key = id + "/" + v;
  let r = runs.get(key);
  if (!r) { r = { game: buildExample(id, v), ticks: 0 }; runs.set(key, r); }
  return r;
};

/** One small view for the whole wiki. It moves from page to page, because a graphics context per picture would be a waste. */
class Stage {
  readonly el = document.createElement("div");
  private view: GridView | null = null;
  private source: ViewSource;
  constructor(game: Game, settings: ViewSource["settings"]) {
    this.source = {
      game, settings, paused: false, speed: 1, eventHooks: new Set(), get state() { return this.game.state; },
      ui: { workspace: "overview", tool: "select", selection: null, areaSel: [], heatmap: false, placeDef: null, placeInv: null, stampBp: null, cableFrom: null, rot: 0 } as unknown as UiState,
      cmd: () => false, select: () => {}, setTool: () => {}, notify: () => {},
    };
  }
  show(game: Game, ex: Spec, settings: ViewSource["settings"]) {
    const focus = Object.values(game.state.facility.live.modules).find((m) => m.defId === ex.focus);
    this.source.game = game;
    this.source.settings = settings;
    this.source.ui.heatmap = !!ex.heat;
    this.source.ui.selection = focus ? { kind: "module", id: focus.id } : null;
  }
  attach(host: HTMLElement) {
    host.appendChild(this.el);
    if (this.view) this.view.setActive(true);
    else { this.view = new GridView(this.source, true); void this.view.mount(this.el); }
  }
  detach() { this.view?.setActive(false); this.el.remove(); }
}
let stage: Stage | null = null;

const STAY = 5200; // ms before the next case

const VALUE: Record<Readout, (r: Reading) => string> = {
  output: (r) => fmtFlops(r.output), temp: (r) => r.temp.toFixed(0) + "°C", room: (r) => r.room.toFixed(0) + "°C", power: (r) => `${(r.power / 1000).toFixed(1)} / ${fmtW(r.supply)}`,
  memory: (r) => fmtBytes(r.memory), bandwidth: (r) => fmtBytes(r.bandwidth) + "/s", latency: (r) => r.latency.toFixed(0) + " µs", errors: (r) => fmtPct(r.errors),
  bonus: (r) => "+" + fmtPct(r.bonus), research: (r) => fmtFlops(r.research), digits: (r) => t("tasks.digits", { n: r.digits }), waiting: (r) => fmtPct(r.waiting), hits: (r) => fmtPct(r.hits), reserve: (r) => fmtPct(r.reserve), pace: (r) => fmtPct(r.pace), valid: (r) => fmtPct(r.valid), memory_us: (r) => Math.round(r.memory_us) + " µs", reads: (r) => t("feed.rate", { x: Math.round(r.reads) }),
};

export function Example({ page }: { page: string }) {
  const spec = pageExample(page, useClient().game.era.id);
  return spec ? <Player key={page} id={spec.id} first={spec.at} /> : null;
}

/** A small hall with its cases side by side. It walks through them until the reader picks one. */
function Player({ id, first }: { id: ExampleId; first?: string }) {
  const c = useClient();
  const ex: Spec = EXAMPLES[id], text = EXAMPLE_TEXT[getLang()][id], names = useMemo(() => Object.keys(ex.variants), [ex]);
  const [at, setAt] = useState(first ?? names[0]);
  const [auto, setAuto] = useState(names.length > 1 && !c.settings.reducedEffects);
  const [, redraw] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const live = useRef({ at, auto });
  live.current = { at, auto };

  useEffect(() => {
    stage ??= new Stage(runOf(id, at).game, c.settings);
    stage.show(runOf(id, at).game, ex, c.settings);
  }, [id, at, ex, c.settings]);

  useEffect(() => {
    // the page appears first, the picture right after it
    let raf = 0, last = performance.now(), acc = 0, shown = 0, drawn = 0, current = live.current.at;
    const start = requestAnimationFrame(() => { if (host.current) stage!.attach(host.current); });
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, now - last);
      last = now;
      const { at: v, auto: go } = live.current;
      if (v !== current) { current = v; shown = 0; }
      const run = runOf(id, v);
      if (run.ticks < SETTLE) {
        // fast-forward until temperatures settle: the reader sees the machine heat up
        const end = performance.now() + 5;
        while (run.ticks < SETTLE && performance.now() < end) { run.game.step(5); run.ticks += 5; }
      } else {
        acc += dt;
        while (acc >= 100) { run.game.step(1); acc -= 100; }
        const next = names.find((n) => runOf(id, n).ticks < SETTLE);
        if (next) { const o = runOf(id, next), end = performance.now() + 4; while (o.ticks < SETTLE && performance.now() < end) { o.game.step(5); o.ticks += 5; } }
        shown += dt;
        if (go && shown > STAY) { shown = 0; setAt(names[(names.indexOf(v) + 1) % names.length]); }
      }
      run.game.drainEvents();
      if (bar.current) bar.current.style.width = Math.min(100, (shown / STAY) * 100) + "%";
      if (now - drawn > 180) { drawn = now; redraw((n) => n + 1); }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(start); cancelAnimationFrame(raf); stage?.detach(); };
  }, [id, names]);

  return (
    <figure className="ex" aria-label={t("ex.title")}>
      <div className="ex-stage" ref={host} />
      <div className="ex-cases">
        {names.map((v) => {
          const run = runs.get(id + "/" + v), r = run && (run.ticks >= SETTLE || v === at) ? readExample(run.game) : null;
          return (
            <button key={v} className={"ex-case" + (v === at ? " on" : "")} aria-pressed={v === at} onClick={() => { setAuto(false); setAt(v); }}>
              <b>{(text.cases as Record<string, string>)[v]}</b>
              {r?.blocked ? <><i className="stop">{t("ex.stopped")}</i><em>{t("blocked." + r.blocked)}</em></> : ex.show.map((k) => (
                <span key={k}>{t("ex." + k)}<i className={k === "output" ? "main" : ""} style={r && (k === "temp") ? { color: "#" + ZONE_COLORS[heatZone(r.temp, run!.game.era.heat)].toString(16).padStart(6, "0") } : undefined}>{r ? VALUE[k](r) : "…"}</i></span>
              ))}
              {auto && v === at && <u ref={bar as RefObject<HTMLElement>} />}
            </button>
          );
        })}
      </div>
      <p>{text.text}</p>
      <small>{t("ex.note")}</small>
    </figure>
  );
}
