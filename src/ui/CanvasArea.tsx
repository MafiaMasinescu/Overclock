import { useContext, useEffect, useRef } from "react";
import { t, modName } from "../i18n";
import { BENCHMARK_MAP } from "../sim/content";
import { fmtFlops, fmtTemp, fmtW } from "../sim/format";
import { ClientCtx, useClient } from "./hooks";
import { I } from "./icons";
import { GridView } from "../render/GridView";
import { eventParams } from "../app/client";
import type { LogEntry } from "../sim/types";

export function CanvasHost({ onView }: { onView: (v: GridView | null) => void }) {
  const c = useContext(ClientCtx);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const v = new GridView(c);
    let alive = true;
    void v.mount(host.current!).then(() => { if (alive) { onView(v); (window as unknown as { __view: GridView }).__view = v; } });
    return () => { alive = false; onView(null); v.destroy(); };
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="canvas-host" ref={host} />;
}

export function FloatTools({ view }: { view: GridView | null }) {
  const c = useClient();
  const s = c.state;
  const cd = s.diagnostics.pulseCooldown / 300;
  return (
    <div className="float-tools">
      <button className={"ftool" + (c.ui.heatmap ? " on" : "")} data-tip={t("build.tool.heatmap")} onClick={() => c.toggleHeatmap()}><I.heat /></button>
      <button className="ftool" data-tip={t("build.tool.pulse")} data-tut="tool-pulse" disabled={cd > 0 || s.prologue.phase !== "done"} onClick={() => c.cmd(c.game.triggerPulse())}>
        <I.pulse />
        {cd > 0 && <span className="cd"><i style={{ width: (1 - cd) * 100 + "%" }} /></span>}
      </button>
      <button className="ftool" data-tip={t("build.tool.fit")} onClick={() => view?.fit()}><I.fit /></button>
    </div>
  );
}

export function DesignBanner() {
  const c = useClient();
  if (!c.state.design) return null;
  const ui = c.ui;
  let hint = t("build.design_hint");
  if (ui.tool === "place") hint = t("build.place_hint");
  if (ui.tool === "power" || ui.tool === "data") hint = ui.cableFrom ? t("build.cable_from", { name: modName(c.state.design.draft.modules[ui.cableFrom]?.defId ?? "") }) : t("build.cable_hint");
  if (ui.tool === "select" && c.game.hasFeature("blueprints")) hint = t("build.select_hint");
  return (
    <div className="design-banner">
      <span className="tag">{t("build.design_mode")}</span>
      <span className="hint">{hint}</span>
    </div>
  );
}

export function Flash() {
  const c = useClient();
  if (!c.ui.flash) return null;
  return <div className={"flash" + (c.ui.flash.ok ? " ok" : "")} key={c.ui.flash.at}>{c.ui.flash.text}</div>;
}

export function EventLog() {
  const c = useClient();
  const s = c.state;
  const ref = useRef<HTMLDivElement>(null);
  const last = s.log[s.log.length - 1]?.id;
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [last, c.ui.logOpen]);
  if (s.prologue.phase !== "done") return null;
  const line = (e: LogEntry) => {
    const sec = Math.floor(e.tick / 10);
    return <div key={e.id} className={"e " + e.severity}><span className="ts">{String(Math.floor(sec / 60)).padStart(2, "0")}:{String(sec % 60).padStart(2, "0")}</span>{t("ev." + e.kind, eventParams(e.params))}</div>;
  };
  const latest = s.log[s.log.length - 1];
  return (
    <div className={"log" + (c.ui.logOpen ? " open" : "")}>
      <button className="log-head" aria-expanded={c.ui.logOpen} title={t("log.title")} onClick={() => { c.ui.logOpen = !c.ui.logOpen; c.notify(); }}>
        <I.log />{c.ui.logOpen || !latest ? <b>{t("log.title")}</b> : line(latest)}<span className="chev">{c.ui.logOpen ? "▾" : "▴"}</span>
      </button>
      {c.ui.logOpen && <div className="entries" ref={ref}>{s.log.slice(-60).map(line)}</div>}
    </div>
  );
}

/** Floating live window while a benchmark runs. */
export function BenchWindow() {
  const c = useClient();
  const run = c.state.benchmarks.active;
  const cv = useRef<HTMLCanvasElement>(null);
  const n = run?.samples.length ?? 0;
  useEffect(() => {
    const el = cv.current;
    if (!el || !run) return;
    const def = BENCHMARK_MAP[run.benchmarkId];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = el.clientWidth, h = el.clientHeight;
    el.width = w * dpr; el.height = h * dpr;
    const g = el.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const maxF = Math.max(def.minAvgFlops * 1.6, ...run.samples.map((p) => p.flops)) * 1.05;
    const X = (tt: number) => 8 + (tt / def.durationSec) * (w - 16);
    const Y = (v: number) => h - 10 - (v / maxF) * (h - 20);
    g.strokeStyle = "rgba(109,255,156,0.6)"; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(8, Y(def.minAvgFlops)); g.lineTo(w - 8, Y(def.minAvgFlops)); g.stroke(); g.setLineDash([]);
    g.fillStyle = "rgba(109,255,156,0.8)"; g.font = "10px IBM Plex Mono"; g.fillText("≥ " + fmtFlops(def.minAvgFlops), 12, Y(def.minAvgFlops) - 4);
    const tempY = (tc: number) => h - 10 - ((tc - 20) / 80) * (h - 20);
    g.strokeStyle = "rgba(255,122,26,0.7)"; g.lineWidth = 1; g.beginPath();
    run.samples.forEach((p, i) => (i ? g.lineTo(X(p.t), tempY(p.temp)) : g.moveTo(X(p.t), tempY(p.temp)))); g.stroke();
    g.strokeStyle = "#4fd8ff"; g.lineWidth = 2; g.shadowColor = "#4fd8ff"; g.shadowBlur = 8; g.beginPath();
    run.samples.forEach((p, i) => (i ? g.lineTo(X(p.t), Y(p.flops)) : g.moveTo(X(p.t), Y(p.flops)))); g.stroke(); g.shadowBlur = 0;
  }, [n, run]);
  if (!run) return null;
  const def = BENCHMARK_MAP[run.benchmarkId];
  const p = run.ticks / (def.durationSec * 10);
  const avg = run.ticks ? run.sumFlops / run.ticks : 0;
  return (
    <div className="panel benchwin">
      <div className="hd">
        <span className="rec" />
        <span className="t">{t("bench." + run.benchmarkId)} · {t("common.cluster", { x: run.clusterLabel })}</span>
        <button className="btn sm danger" onClick={() => c.cmd(c.game.cancelBenchmark())}>{t("ops.cancel_bench")}</button>
      </div>
      <canvas ref={cv} />
      <div style={{ padding: "0 12px" }}><div className="bar cyan"><i style={{ width: p * 100 + "%" }} /></div></div>
      <div className="stats">
        <div>AVG<b style={{ color: avg >= def.minAvgFlops ? "var(--green)" : "var(--text)" }}>{fmtFlops(avg)}</b></div>
        <div>MAX T<b style={{ color: run.maxTemp > def.maxTempC ? "var(--red)" : "var(--text)" }}>{fmtTemp(run.maxTemp)}</b></div>
        <div>PEAK W<b>{fmtW(run.peakPower)}</b></div>
      </div>
    </div>
  );
}
