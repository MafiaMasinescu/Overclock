import { useEffect, useRef, useState } from "react";
import { t, taskName, getLang } from "../i18n";
import { BENCHMARK_MAP, MODULE_MAP } from "../sim/content";
import { modName } from "../i18n";
import { dynPower } from "../sim/sim";
import { fmtCash, fmtFlops, fmtPct, fmtTemp, fmtW } from "../sim/format";
import { useClient } from "./hooks";
import { I } from "./icons";

export function ApplyModal() {
  const c = useClient();
  const lang = getLang();
  if (!c.ui.applyOpen) return null;
  const p = c.game.previewApply();
  const close = () => { c.ui.applyOpen = false; c.notify(); };
  if (!p) { close(); return null; }
  const sign = (v: number, f: (x: number) => string) => (v >= 0 ? "+" : "−") + f(Math.abs(v));
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="mh"><I.build size={18} /><h2>{t("apply.title")}</h2></div>
        <div className="mb">
          <div className="bill">
            <span className="k">{t("apply.added")}</span><span className="v">{p.added.length}</span>
            <span className="k">{t("apply.removed")}</span><span className="v">{p.removed.length}</span>
            <span className="k">{t("apply.moved")}</span><span className="v">{p.moved.length}</span>
            <span className="k">{t("apply.routes")}</span><span className="v">{p.routesChanged}</span>
            <span className="k">{t("apply.purchase")}</span><span className="v">{fmtCash(p.purchaseCost, lang)}</span>
            {p.fromInventory > 0 && <><span className="k">{t("apply.inventory")}</span><span className="v">{p.fromInventory}</span></>}
            <span className="k">{t("apply.labor")}</span><span className="v">{fmtCash(p.labor, lang)}</span>
            <span className="k">{t("apply.downtime")}</span><span className="v">{p.downtimeSec.toFixed(1)} s</span>
            <span className="k">{t("apply.delta_compute")}</span><span className="v" style={{ color: "var(--cyan)" }}>{sign(p.deltaFlops, (x) => fmtFlops(x, 0))}</span>
            <span className="k">{t("apply.delta_power")}</span><span className="v" style={{ color: "var(--orange)" }}>{sign(p.deltaPowerW, fmtW)}</span>
            <span className="k">{t("apply.delta_heat")}</span><span className="v" style={{ color: "#ff6a4a" }}>{sign(p.deltaHeatW, fmtW)}</span>
            <span className="k tot">{t("apply.total")}</span><span className="v tot">{fmtCash(p.total, lang)}</span>
          </div>
          {p.tasksAtRisk.length > 0 && <div className="alert"><I.warn /> {t("apply.at_risk")}: {p.tasksAtRisk.map(taskName).join(", ")}</div>}
          <div className="issues">
            {p.issues.length === 0 ? <div className="alert ok"><I.check /> {t("apply.no_issues")}</div> : p.issues.map((i) => <div key={i} className="alert bad"><I.warn /> {t("issue." + i)}</div>)}
          </div>
          {!p.canAfford && <div className="alert bad"><I.warn /> {t("apply.cannot_afford")}</div>}
        </div>
        <div className="mf">
          <button className="btn ghost" onClick={close}>{t("common.cancel")}</button>
          <button className="btn primary" data-tut="modal-apply" disabled={!p.canAfford} onClick={() => { if (c.cmd(c.game.applyDesign())) { c.ui.applyOpen = false; c.setTool("select"); } }}>{t("apply.confirm")}</button>
        </div>
      </div>
    </div>
  );
}

export function BenchResult() {
  const c = useClient();
  const id = c.ui.benchView;
  if (!id) return null;
  const r = c.state.benchmarks.history.find((h) => h.runId === id);
  const close = () => { c.ui.benchView = null; c.notify(); };
  if (!r) return null;
  const d = BENCHMARK_MAP[r.benchmarkId];
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: "min(620px, 92vw)" }}>
        <div className="mh"><I.award size={18} /><h2>{t("bench." + r.benchmarkId)}</h2><span style={{ flex: 1 }} /><span style={{ color: "var(--dim)" }}>{t("common.cluster", { x: r.clusterLabel })} · {r.profile}</span></div>
        <div className="mb" style={{ position: "relative" }}>
          <div className={"stamp anim" + (r.passed ? "" : " no")} style={{ position: "absolute", right: 22, top: 12, fontSize: 18 }}>{r.passed ? t("ops.certified") : t("ops.not_certified")}</div>
          <div style={{ fontFamily: "var(--display)", fontSize: 14, color: r.passed ? "var(--green)" : "var(--red)" }}>{r.passed ? t("ops.result.pass") : t("ops.result.fail")}</div>
          <ResultChart samples={r.samples} min={d.minAvgFlops} dur={d.durationSec} />
          <div className="bill">
            <span className="k">AVG</span><span className="v" style={{ color: r.avgFlops >= d.minAvgFlops ? "var(--green)" : "var(--red)" }}>{fmtFlops(r.avgFlops)} / {fmtFlops(d.minAvgFlops)}</span>
            <span className="k">PEAK</span><span className="v">{fmtFlops(r.peakFlops)}</span>
            <span className="k">{t("ops.req.valid", { p: fmtPct(d.minValid) })}</span><span className="v">{fmtPct(r.validRate, 1)}</span>
            <span className="k">{t("ops.req.retry", { p: fmtPct(d.maxRetry) })}</span><span className="v">{fmtPct(r.retryRate, 1)}</span>
            <span className="k">MAX T</span><span className="v">{fmtTemp(r.maxTempC)}</span>
            <span className="k">POWER avg / peak</span><span className="v">{fmtW(r.avgPowerW)} / {fmtW(r.peakPowerW)}</span>
          </div>
          {r.failures.map((f) => <div key={f} className="alert bad"><I.x /> {t("ops.fail." + f)}</div>)}
        </div>
        <div className="mf"><button className="btn primary" onClick={close}>{t("common.close")}</button></div>
      </div>
    </div>
  );
}

function ResultChart({ samples, min, dur }: { samples: { t: number; flops: number; temp: number }[]; min: number; dur: number }) {
  const W = 560, H = 120;
  const maxF = Math.max(min * 1.5, ...samples.map((s) => s.flops)) * 1.05;
  const X = (x: number) => 4 + (x / dur) * (W - 8);
  const Y = (v: number) => H - 6 - (v / maxF) * (H - 12);
  const TY = (v: number) => H - 6 - ((v - 20) / 80) * (H - 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", background: "#0b0a08", borderRadius: 6, border: "1px solid var(--line)" }}>
      <line x1={4} x2={W - 4} y1={Y(min)} y2={Y(min)} stroke="#6dff9c" strokeDasharray="5 4" opacity={0.7} />
      <polyline points={samples.map((s) => `${X(s.t)},${TY(s.temp)}`).join(" ")} fill="none" stroke="#ff7a1a" strokeWidth={1} opacity={0.8} />
      <polyline points={samples.map((s) => `${X(s.t)},${Y(s.flops)}`).join(" ")} fill="none" stroke="#4fd8ff" strokeWidth={2} style={{ filter: "drop-shadow(0 0 4px #4fd8ff)" }} />
    </svg>
  );
}

export function Toasts() {
  const c = useClient();
  return (
    <div className="toasts">
      {c.ui.toasts.map((x) => (
        <div key={x.id} className={"toast " + x.kind}>
          {x.kind === "achievement" ? (<><div className="medal"><I.star /></div><div><div className="tt">{x.title}</div><div className="tb">{x.body}</div></div></>) : <div className="tt">{x.title}</div>}
        </div>
      ))}
    </div>
  );
}

export function TagInfo() {
  const c = useClient();
  const tag = c.ui.infoTag;
  if (!tag) return null;
  const close = () => { c.ui.infoTag = null; c.notify(); };
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: "min(440px, 92vw)" }}>
        <div className="mh"><I.info /><h2>{t("tag." + tag)}</h2></div>
        <div className="mb"><div style={{ lineHeight: 1.6 }}>{t("tagd." + tag)}</div>
          <div style={{ fontSize: 11, color: "var(--dim)" }}>{t("tags.matches", { list: c.state.facility.clusters.filter((x) => x.valid).map((x) => `${x.label} (serial ${x.suit.serial.toFixed(2)}, parallel ${x.suit.parallel.toFixed(2)}, bw ${x.suit.bandwidth.toFixed(2)})`).join("; ") || "—" })}</div>
        </div>
        <div className="mf"><button className="btn" onClick={close}>{t("common.close")}</button></div>
      </div>
    </div>
  );
}

export function Console() {
  const c = useClient();
  const [lines, setLines] = useState<string[]>([t("con.help")]);
  const [val, setVal] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, [c.ui.consoleOpen]);
  if (!c.ui.consoleOpen) return null;
  return (
    <div className="console">
      <div className="out">{lines.join("\n")}</div>
      <input ref={ref} value={val} placeholder="> " onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter" && val.trim()) { const out = c.debug(val); setLines((l) => [...l.slice(-30), "> " + val, out]); setVal(""); }
        if (e.key === "Escape" || e.key === "`") { c.ui.consoleOpen = false; c.notify(); }
      }} />
    </div>
  );
}

export function InfoLens() {
  const c = useClient();
  const [lvl, setLvl] = useState(0);
  const id = c.ui.infoLens;
  if (!id) return null;
  const m = c.state.design?.draft.modules[id] ?? c.state.facility.live.modules[id];
  const close = () => { c.ui.infoLens = null; c.notify(); };
  if (!m) return null;
  const def = MODULE_MAP[m.defId];
  const rt = c.state.facility.runtime[id];
  const bin = m.bin;
  const f = def.overclockable ? m.oc : null;
  const levels = ["Quick", "Engineering", "Formula"];
  return (
    <div className="modal-back" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: "min(520px, 92vw)" }}>
        <div className="mh"><I.info /><h2>{modName(m.defId)}</h2><span style={{ flex: 1 }} />
          <div className="seg">{levels.map((l, i) => <button key={l} className={lvl === i ? "on" : ""} onClick={() => setLvl(i)}>{l}</button>)}</div>
        </div>
        <div className="mb" style={{ lineHeight: 1.6 }}>
          {lvl === 0 && <div>{t("modd." + m.defId)}</div>}
          {lvl === 1 && (
            <div className="bill">
              <span className="k">{t("insp.power")}</span><span className="v">{fmtW(def.idleW)} idle · {fmtW(def.loadW)} load</span>
              <span className="k">{t("insp.heat")}</span><span className="v">{fmtW(def.heatW)}</span>
              {def.computeFlops > 0 && <><span className="k">{t("insp.compute")}</span><span className="v">{fmtFlops(def.computeFlops)} · {def.precisionDigits}d</span></>}
              {def.memoryBytes > 0 && <><span className="k">{t("insp.memory")}</span><span className="v">{def.memoryBytes} B · {def.bandwidthBps} B/s</span></>}
              <span className="k">Suitability</span><span className="v">S {def.suit.serial} · P {def.suit.parallel} · M {def.suit.memory} · BW {def.suit.bandwidth} · L {def.suit.latency}</span>
              <span className="k">Thermal</span><span className="v">{def.thermal.normal}/{def.thermal.warning}/{def.thermal.critical}/{def.thermal.shutdown}°C</span>
              <span className="k">Warm-up</span><span className="v">{(def.startupTicks / 10).toFixed(1)} s</span>
            </div>
          )}
          {lvl === 2 && (
            <div style={{ fontFamily: "var(--mono)", fontSize: 11.5, color: "var(--dim)" }}>
              <div>theoretical = base × bin.compute × freq × online</div>
              <div style={{ color: "var(--cyan)" }}>= {def.computeFlops} × {(bin?.compute ?? 1).toFixed(3)} × {(f ? (f.profile === "manual" ? f.freq : f.profile === "boost" ? 1.25 : f.profile === "eco" ? 0.8 : 1) : 1).toFixed(2)} → {fmtFlops(rt?.theoreticalFlops ?? 0)}</div>
              <div style={{ marginTop: 8 }}>power = {rt?.busy ? "load × V²·f" : "idle"} / bin.efficiency</div>
              <div style={{ color: "var(--orange)" }}>= {rt?.busy ? `${def.loadW} × ${(f ? dynPower(f) : 1).toFixed(3)}` : def.idleW} / {(bin?.efficiency ?? 1).toFixed(3)} → {fmtW(rt?.requestedW ?? 0)}</div>
              <div style={{ marginTop: 8 }}>heat = heatAtLoad × delivered / fullLoad / bin.thermal → {fmtW(rt?.heatW ?? 0)}</div>
              <div style={{ marginTop: 8 }}>stability = 1 − retry − invalid → {(rt?.stabilityFactor ?? 1).toFixed(3)} · thermal factor {(rt?.thermalFactor ?? 1).toFixed(3)}</div>
            </div>
          )}
        </div>
        <div className="mf"><button className="btn" onClick={close}>{t("common.close")}</button></div>
      </div>
    </div>
  );
}
