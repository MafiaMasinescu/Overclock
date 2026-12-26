import { useContext, useEffect, useRef } from "react";
import { t } from "../i18n";
import { BENCHMARK_MAP } from "../sim/content";
import { fmtFlops, fmtTemp, fmtW } from "../sim/format";
import { ClientCtx, useClient } from "./hooks";
import { I } from "./icons";
import { GridView } from "../render/GridView";
import { GERMANIUM_LIMIT, HEAT_ZONES, heatCss } from "../render/heat";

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

/** View switches, hung on the back wall above the grid. */
export function ViewTools({ view }: { view: GridView | null }) {
  const c = useClient();
  const s = c.state;
  const cd = s.diagnostics.pulseCooldown / 300;
  return (
    <div className="viewtools">
      {view?.zoomed && <button className="vtool" onClick={() => view.fit()}><I.fit />{t("view.fit")}</button>}
      {c.has("pulse") && !s.design && (
        <button className="vtool" title={t("view.pulse_hint")} data-tut="tool-pulse" disabled={cd > 0} onClick={() => c.cmd(c.game.triggerPulse())}>
          <I.pulse />{t("view.pulse")}{cd > 0 && <span className="cd"><i style={{ width: (1 - cd) * 100 + "%" }} /></span>}
        </button>
      )}
      {c.has("heat") && <button className={"vtool" + (c.ui.heatmap ? " on" : "")} title={t("build.tool.heatmap")} data-tut="tool-heat" aria-pressed={c.ui.heatmap} onClick={() => c.toggleHeatmap()}><I.heat />{t("view.heat")}</button>}
    </div>
  );
}

/** What the colours mean, printed on the front wall below the grid. */
export function HeatLegend() {
  const c = useClient();
  if (!c.ui.heatmap || c.ui.workspace !== "overview") return null;
  return (
    <div className="heatkey" title={t("heat.note")}>
      {HEAT_ZONES.map((z, i) => (
        <span key={z.key} style={{ flexGrow: z.key === "fine" ? 1.3 : 1 }}>
          <i style={{ background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((k) => heatCss(z.from + (z.to - z.from) * k)).join(",")})` }} />
          <b>{t("heat." + z.key)}</b><em>{i === 0 ? `< ${z.to}°` : i === HEAT_ZONES.length - 1 ? `${z.from}°+` : `${z.from}–${z.to}°`}</em>
        </span>
      ))}
      {c.state.campaign.era === "transistor" && <span className="ge"><i />{t("heat.germanium", { t: GERMANIUM_LIMIT })}</span>}
    </div>
  );
}

/** Two words. The explanation comes on hover or focus. */
export function DesignPill() {
  return <div className="design-pill" tabIndex={0}>{t("build.design_mode")}<span>{t("build.design_hint")}</span></div>;
}

export function Flash() {
  const c = useClient();
  if (!c.ui.flash) return null;
  return <div className={"flash" + (c.ui.flash.ok ? " ok" : "")} key={c.ui.flash.at}>{c.ui.flash.text}</div>;
}

/** Live window in the dock while a benchmark runs. */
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
      <div style={{ padding: "0 10px" }}><div className="bar cyan"><i style={{ width: p * 100 + "%" }} /></div></div>
      <div className="stats">
        <div>AVG<b style={{ color: avg >= def.minAvgFlops ? "var(--green)" : "var(--text)" }}>{fmtFlops(avg)}</b></div>
        <div>MAX T<b style={{ color: run.maxTemp > def.maxTempC ? "var(--red)" : "var(--text)" }}>{fmtTemp(run.maxTemp)}</b></div>
        <div>PEAK W<b>{fmtW(run.peakPower)}</b></div>
      </div>
    </div>
  );
}
