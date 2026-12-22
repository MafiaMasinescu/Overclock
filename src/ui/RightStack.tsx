import { useState } from "react";
import { t, modName, taskName, resName, getLang } from "../i18n";
import { MODULE_MAP, RESEARCH_MAP, TASK_MAP } from "../sim/content";
import { fmtBytes, fmtCash, fmtDuration, fmtFlops, fmtPct, fmtTemp, fmtW } from "../sim/format";
import type { BreakdownFactor, ClusterInfo, ComputeBreakdown, TaskInstance } from "../sim/types";
import { useClient, useThumbs } from "./hooks";
import { I } from "./icons";
import { Bar, Spark, TagChip, Thumb } from "./widgets";
import type { GameClient } from "../app/client";
import { CLUSTER_COLORS } from "../render/GridView";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
export const clusterColor = (c: GameClient, id: string) => hex(CLUSTER_COLORS[Math.max(0, c.state.facility.clusters.findIndex((x) => x.id === id)) % CLUSTER_COLORS.length]);

export function TaskGlyph({ cat, color }: { cat: string; color: string }) {
  return cat === "service" ? <I.service color={color} /> : cat === "experiment" ? <I.flask color={color} /> : <I.task color={color} />;
}

function TaskCard({ task, idx }: { task: TaskInstance; idx: number }) {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const def = TASK_MAP[task.defId];
  const [confirm, setConfirm] = useState(false);
  const phase = def.phases[task.phase];
  const total = def.phases.reduce((a, p) => a + p.ops, 0);
  const done = def.phases.slice(0, task.phase).reduce((a, p) => a + p.ops, 0) + task.phaseOps;
  const pct = def.category === "service" ? (s.tick - task.windowStart) / (def.windowSec * 10) : done / total;
  const leftTicks = task.deadlineTick !== null ? task.deadlineTick - s.tick : null;
  const color = def.category === "service" ? "#6dff9c" : def.category === "experiment" ? "#b07cff" : "#4fd8ff";
  const clusters = s.facility.clusters.filter((x) => x.moduleIds.length > 1 || x.valid);
  return (
    <div className={"task" + (task.atRisk ? " risk" : "") + (task.status === "hold" ? " hold" : "")} data-tut={"task-card-" + idx}>
      <div className="top">
        <div className="glyph"><TaskGlyph cat={def.category} color={color} /></div>
        <div style={{ minWidth: 0 }}>
          <div className="name">{taskName(def.id)}</div>
          <div className="kind">{t("tasks." + def.category)}{def.phases.length > 1 ? " · " + t("tasks.phase", { n: task.phase + 1, m: def.phases.length }) : ""}</div>
        </div>
        <div className="pct">{def.category === "service" ? fmtPct(task.phaseOps / Math.max(1, s.tick - task.windowStart)) : fmtPct(pct)}</div>
      </div>
      <Bar value={pct} className={def.category === "service" ? "" : def.category === "experiment" ? "violet" : "cyan"} />
      <div className="tags">{phase.tags.map((tg) => <TagChip key={tg} tag={tg} onInfo={(x) => { c.ui.infoTag = x; c.notify(); }} />)}</div>
      {def.category === "service" ? (
        <>
          <div className="line"><span>{t("tasks.sla", { f: fmtFlops(def.slaFlops) })}</span><b className={task.delivered >= def.slaFlops ? "ok" : "bad"}>{fmtFlops(task.delivered)}</b></div>
          <div className="line"><span>{t("tasks.window", { p: Math.round((task.phaseOps / Math.max(1, s.tick - task.windowStart)) * 100), n: task.windowsPaid, m: task.windowsMissed })}</span><b className="ok">{fmtCash(task.earned, lang)}</b></div>
        </>
      ) : (
        <>
          <div className="line"><span>{fmtFlops(task.delivered)}</span><span>{task.etaTicks !== null ? t("tasks.eta", { t: fmtDuration(task.etaTicks / 10) }) : "—"}</span></div>
          {leftTicks !== null && <div className="line"><span className={task.atRisk ? "bad" : ""}>{task.atRisk ? "⚠ " + t("tasks.at_risk") : t("tasks.deadline", { t: fmtDuration(leftTicks / 10) })}</span><b>{fmtCash(c.game.taskReward(def.id).payout, lang)}</b></div>}
        </>
      )}
      {task.blocked && task.blocked !== "hold" && <div className="blocked"><I.warn /> {t("blocked." + task.blocked)}</div>}
      <div className="ctrls">
        <select value={task.clusterId ?? ""} onChange={(e) => c.cmd(c.game.allocateTask(task.id, e.target.value || null))} title={t("tasks.cluster")}>
          {!task.clusterId && <option value="">—</option>}
          {clusters.map((cl) => <option key={cl.id} value={cl.id}>{t("common.cluster", { x: cl.label })}</option>)}
        </select>
        {def.category !== "service" && (
          <input className="slider" type="range" min={0.1} max={1} step={0.05} value={task.weight} title={t("tasks.priority") + " " + Math.round(task.weight * 100) + "%"} onChange={(e) => c.cmd(c.game.allocateTask(task.id, task.clusterId, Number(e.target.value)))} />
        )}
        {def.category === "service" && <span style={{ flex: 1, fontSize: 10, color: "var(--faint)" }}>{fmtPct(task.share)}</span>}
        <button className="btn sm ghost" onClick={() => c.cmd(c.game.setTaskHold(task.id, task.status !== "hold"), "click")}>{task.status === "hold" ? t("tasks.resume") : t("tasks.hold")}</button>
        {!confirm ? <button className="btn sm ghost" title={t("tasks.abandon")} onClick={() => setConfirm(true)}><I.x /></button>
          : <button className="btn sm danger" title={t("tasks.abandon_confirm", { p: fmtCash(def.abandonPenalty, lang) })} onClick={() => { c.cmd(c.game.abandonTask(task.id), "remove"); setConfirm(false); }}>{fmtCash(def.abandonPenalty, lang)}?</button>}
      </div>
    </div>
  );
}

export function TasksPanel() {
  const c = useClient();
  const s = c.state;
  const active = c.game.activeTasks();
  return (
    <section className="panel" data-tut="tasks-panel">
      <div className="panel-title"><span className="tick" />{t("tasks.title")}<span className="spacer" />
        <span className="slots">{Array.from({ length: s.tasks.slots }, (_, i) => <i key={i} className={i < active.length ? "on" : ""} />)}</span>
      </div>
      {active.length === 0 && <div style={{ padding: 12, color: "var(--faint)", fontSize: 11 }}>{t("tasks.none")}</div>}
      {active.map((tk, i) => <TaskCard key={tk.id} task={tk} idx={i} />)}
      {s.research.active && <ResearchMini />}
    </section>
  );
}

function ResearchMini() {
  const c = useClient();
  const a = c.state.research.active!;
  const def = RESEARCH_MAP[a.id];
  const d = c.state.research.delivered;
  return (
    <div className="task" style={{ borderColor: "rgba(176,124,255,0.4)" }} onClick={() => c.setWorkspace("research")}>
      <div className="top">
        <div className="glyph"><I.flask color="#b07cff" /></div>
        <div style={{ minWidth: 0 }}>
          <div className="name">{resName(a.id)}</div>
          <div className="kind" style={{ color: "var(--violet)" }}>{t("res.title").toUpperCase()} · {fmtPct(a.share)}</div>
        </div>
        <div className="pct" style={{ color: "var(--violet)" }}>{fmtPct(a.progress / def.ops)}</div>
      </div>
      <Bar value={a.progress / def.ops} className="violet" />
      <div className="line"><span>{fmtFlops(d)}</span><span>{d > 0 ? t("tasks.eta", { t: fmtDuration((def.ops - a.progress) / d) }) : "—"}</span></div>
    </div>
  );
}

// ---------- telemetry ----------

export function TelemetryPanel() {
  const c = useClient();
  const s = c.state, f = s.facility;
  const lang = getLang();
  const tel = s.telemetry.slice(-180);
  const preset = c.ui.telemetry;
  const alerts: { cls: string; text: string }[] = [];
  for (const [id, r] of Object.entries(f.runtime)) {
    const m = f.live.modules[id];
    const def = MODULE_MAP[m.defId];
    if (def.category === "cooling" || def.category === "power") continue;
    if (r.tempC >= def.thermal.warning) alerts.push({ cls: r.tempC >= def.thermal.critical ? "bad" : "", text: t("tel.alert.hot", { m: modName(m.defId), t: fmtTemp(r.tempC) }) });
  }
  const unp = Object.values(f.runtime).filter((r) => r.limit === "no-power").length;
  if (unp) alerts.push({ cls: "bad", text: t("tel.alert.unpowered", { n: unp }) });
  if (f.demandW > f.supplyW + 1 && f.supplyW > 0) alerts.push({ cls: "bad", text: t("tel.alert.capacity") });
  if (f.totalHeatW > f.extractionW) alerts.push({ cls: "", text: t("tel.alert.room") });
  const bn = c.game.biggestBottleneck();
  const set = (p: typeof preset) => { c.ui.telemetry = p; c.notify(); };
  return (
    <section className="panel">
      <div className="panel-title"><span className="tick" style={{ background: "var(--cyan)" }} />{t("tel.title")}<span className="spacer" />
        <span className="tel-presets">
          {(["compact", "standard", "diagnostics"] as const).map((p) => <button key={p} className={preset === p ? "on" : ""} onClick={() => set(p)}>{t("tel." + p).slice(0, 4).toUpperCase()}</button>)}
        </span>
      </div>
      <div className="tel">
        <div className="bottleneck"><I.warn /> <span>{t("tel.bottleneck")}:</span> {bn ? <b>{(t("factor." + bn.factor) !== "factor." + bn.factor ? t("factor." + bn.factor) : t("blocked." + bn.factor)).toUpperCase()}</b> : <span style={{ color: "var(--green)" }}>{t("tel.no_bottleneck")}</span>}</div>
        {alerts.length === 0 ? <div className="alert ok"><I.check /> {t("tel.no_alerts")}</div> : alerts.slice(0, preset === "compact" ? 2 : 4).map((a, i) => <div key={i} className={"alert " + a.cls}><I.warn /> {a.text}</div>)}
        {preset !== "compact" && tel.length > 1 && (
          <>
            <div className="tel-row"><span className="k">{t("tel.useful")}</span><span className="v" style={{ color: "var(--cyan)" }}>{fmtFlops(f.usefulTotal)}</span>
              <Spark data={tel.map((p) => p.useful)} ref2={tel.map((p) => p.theoretical)} ref2color="rgba(79,216,255,0.35)" color="#4fd8ff" /></div>
            <div className="tel-row"><span className="k">{t("tel.power")}</span><span className="v" style={{ color: "var(--orange)" }}>{fmtW(f.deliveredW)} / {fmtW(f.supplyW)}</span>
              <Spark data={tel.map((p) => p.powerW)} ref2={tel.map((p) => p.capW)} ref2color="rgba(255,59,59,0.5)" color="#ff7a1a" /></div>
            <div className="tel-row"><span className="k">{t("tel.temp")}</span><span className="v">{fmtTemp(tel[tel.length - 1].maxT)} / {fmtTemp(tel[tel.length - 1].avgT)}</span>
              <Spark data={tel.map((p) => p.maxT)} ref2={tel.map((p) => p.avgT)} ref2color="rgba(255,210,122,0.4)" color="#ff5a3a" min={20} /></div>
            <div className="tel-row"><span className="k">{t("tel.cash")}</span><span className="v" style={{ color: "var(--green)" }}>{fmtCash(s.economy.cash, lang)}</span>
              <Spark data={tel.map((p) => p.cash)} color="#6dff9c" min={Math.min(0, ...tel.map((p) => p.cash))} /></div>
          </>
        )}
        {preset === "diagnostics" && (
          <>
            <div className="tel-row"><span className="k">{t("tel.retry")}</span><span className="v">{fmtPct(tel[tel.length - 1]?.retry ?? 0, 1)}</span>
              <Spark data={tel.map((p) => p.retry)} color="#b07cff" /></div>
            <div className="kv">
              <span className="k">{t("tel.room")}</span><span className="v">{fmtTemp(f.roomTempC)}</span>
              <span className="k">{t("tel.extraction")}</span><span className={"v " + (f.totalHeatW > f.extractionW ? "bad" : "")}>{fmtW(f.totalHeatW)} / {fmtW(f.extractionW)}</span>
              <span className="k">{t("tel.opcost")}</span><span className="v">{fmtCash(s.economy.opCostPerMin, lang, 1)}{t("common.per_min")}</span>
              <span className="k">{t("tel.income")}</span><span className={"v " + (s.economy.incomePerMin >= 0 ? "good" : "bad")}>{fmtCash(s.economy.incomePerMin, lang)}{t("common.per_min")}</span>
              <span className="k">RD · REP</span><span className="v">{Math.floor(s.research.rd)} · {s.campaign.reputation.toFixed(1)}</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

// ---------- inspector ----------

const ORDER: BreakdownFactor[] = ["power", "thermal", "memory", "interconnect", "suitability", "stability", "precision", "research"];

export function Waterfall({ b, highlight }: { b: ComputeBreakdown; highlight?: string | null }) {
  const [explain, setExplain] = useState(false);
  const max = Math.max(b.theoretical, b.theoretical * Math.max(1, b.factors.suitability));
  let v = b.theoretical;
  const rows = ORDER.map((k) => {
    const before = v;
    v = v * b.factors[k];
    return { k, before, after: v, f: b.factors[k] };
  });
  const W = (x: number) => (max > 0 ? (x / max) * 100 : 0);
  return (
    <div className="wf">
      <div className="row"><span className="k">{t("factor.theoretical")}</span><div className="track"><i className="keep" style={{ left: 0, width: W(b.theoretical) + "%" }} /></div><span className="v">{fmtFlops(b.theoretical, 1)}</span></div>
      {rows.map((r) => (
        <div key={r.k} className={"row" + (highlight === r.k ? " hi" : "")} title={t("factor.hint." + r.k)}>
          <span className="k">{t("factor." + r.k)}</span>
          <div className="track">
            <i className="keep" style={{ left: 0, width: W(Math.min(r.before, r.after)) + "%" }} />
            {r.f < 1 && <i className="loss" style={{ left: W(r.after) + "%", width: W(r.before - r.after) + "%" }} />}
            {r.f > 1 && <i className="gain" style={{ left: W(r.before) + "%", width: W(r.after - r.before) + "%" }} />}
          </div>
          <span className="v" style={{ color: r.f < 0.999 ? "#ff8a80" : r.f > 1.001 ? "var(--green)" : "var(--dim)" }}>×{r.f.toFixed(2)}</span>
        </div>
      ))}
      <div className="row total"><span className="k">{t("factor.useful")}</span><div className="track"><i className="keep" style={{ left: 0, width: W(b.useful) + "%", background: "var(--cyan)", boxShadow: "0 0 8px var(--cyan)" }} /></div><span className="v">{fmtFlops(b.useful, 1)}</span></div>
      <button className="btn sm ghost" style={{ marginTop: 6, alignSelf: "flex-start" }} onClick={() => setExplain(!explain)}>{t("factor.explain")}</button>
      {explain && (
        <ol className="explain">
          {b.losses.length === 0 ? <li>{t("tel.no_bottleneck")}</li> : b.losses.map((l) => <li key={l.factor}><b>{t("factor." + l.factor)}</b> −{fmtFlops(l.lost, 1)} — {t("factor.hint." + l.factor)}</li>)}
        </ol>
      )}
    </div>
  );
}

function ClusterInspector({ cl }: { cl: ClusterInfo }) {
  const c = useClient();
  const s = c.state;
  const task = c.game.activeTasks().find((x) => x.clusterId === cl.id && x.breakdown);
  const col = clusterColor(c, cl.id);
  const hi = s.diagnostics.pulseUntil > s.tick ? s.diagnostics.pulseFactor : null;
  return (
    <div className="insp">
      <div className="hd">
        <div className="ccard" style={{ padding: 0, border: 0, background: "none" }}><div className="hex" style={{ background: cl.valid ? col : "#555" }}>{cl.label}</div></div>
        <div>
          <div className="nm">{t("insp.cluster", { x: cl.label })}</div>
          <div className="sub">{t("insp.cluster_modules", { n: cl.moduleIds.length })} · <span style={{ color: cl.valid ? "var(--green)" : "var(--red)" }}>{cl.valid ? t("insp.valid") : t("insp.not_runnable")}</span></div>
        </div>
      </div>
      {cl.issues.length > 0 && <div className="issues">{cl.issues.map((i) => <div key={i} className="alert bad"><I.warn /> {t("issue." + i)}</div>)}</div>}
      <div className="kv">
        <span className="k">{t("factor.theoretical")}</span><span className="v">{fmtFlops(cl.theoretical)}</span>
        <span className="k">{t("insp.compute")} (P·T·S)</span><span className="v" style={{ color: "var(--cyan)" }}>{fmtFlops(cl.available)}</span>
        <span className="k">{t("insp.memory")}</span><span className="v">{fmtBytes(cl.memoryBytes)}</span>
        <span className="k">{t("insp.bandwidth")}</span><span className="v">{fmtBytes(cl.bandwidthBps)}/s</span>
        <span className="k">{t("insp.latency")}</span><span className="v">{cl.latencyUs.toFixed(0)} µs</span>
        <span className="k">{t("insp.precision")}</span><span className="v">{t("tasks.digits", { n: cl.precision })}</span>
        <span className="k">I/O</span><span className="v">{cl.hasIo ? "✓" : "—"}</span>
        <span className="k">{t("insp.retry")} / {t("insp.invalid")}</span><span className={"v " + (cl.retryRate + cl.invalidRate > 0.05 ? "warn" : "")}>{fmtPct(cl.retryRate, 1)} / {fmtPct(cl.invalidRate, 1)}</span>
        <span className="k">{t("insp.temperature")}</span><span className={"v " + (cl.maxTempC > 70 ? "warn" : "")}>{fmtTemp(cl.maxTempC)}</span>
      </div>
      {task?.breakdown && (
        <div>
          <div className="panel-title" style={{ padding: "4px 0 6px", border: 0 }}>{t("insp.waterfall")}</div>
          <div style={{ fontSize: 10.5, color: "var(--faint)", marginBottom: 6 }}>{t("insp.task_on", { t: taskName(task.defId) })}</div>
          <Waterfall b={task.breakdown} highlight={hi} />
        </div>
      )}
    </div>
  );
}

function ModuleInspector({ id }: { id: string }) {
  const c = useClient();
  const thumbs = useThumbs();
  const s = c.state;
  const m = s.design?.draft.modules[id] ?? s.facility.live.modules[id];
  if (!m) return <div className="insp" style={{ color: "var(--faint)" }}>{t("insp.none")}</div>;
  const def = MODULE_MAP[m.defId];
  const live = s.facility.live.modules[id];
  const rt = live ? s.facility.runtime[id] : null;
  const bin = live?.bin ?? m.bin;
  const cl = rt?.clusterId ? c.game.clusterById(rt.clusterId) : undefined;
  const row = (k: string, base: number, ratio: number | undefined, fmt: (v: number) => string, invert = false) => {
    const actual = ratio ? base * ratio : base;
    const better = ratio ? (invert ? ratio < 1 : ratio > 1) : false;
    const worse = ratio ? (invert ? ratio > 1 : ratio < 1) : false;
    return (
      <>
        <span>{k}</span><span className="base">{fmt(base)}</span><span className={better ? "up" : worse ? "dn" : "eq"}>{ratio ? fmt(actual) : "—"}</span>
      </>
    );
  };
  const q = bin ? (bin.compute + bin.efficiency + bin.thermal + bin.stability) / 4 : 1;
  const tpos = rt ? Math.max(0, Math.min(1, (rt.tempC - 20) / (def.thermal.shutdown + 5 - 20))) : 0;
  return (
    <div className="insp">
      <div className="hd">
        <Thumb src={thumbs[m.defId]} size={84} />
        <div>
          <div className="nm">{modName(m.defId)}</div>
          <div className="sub">{t("cat." + def.category)} · {def.w}×{def.h}{live ? " · " + t("status." + live.status) : " · DRAFT"}</div>
        </div>
      </div>
      <div className="desc">{t("modd." + m.defId)} <button className="btn sm ghost" style={{ height: 20, padding: "0 6px", marginLeft: 4 }} onClick={() => { c.ui.infoLens = id; c.notify(); }}>{t("insp.info")} (I)</button></div>
      {bin && (
        <div>
          <div className="spec">
            <span className="h">Spec</span><span className="h" style={{ textAlign: "right" }}>{t("insp.base")}</span><span className="h" style={{ textAlign: "right" }}>{t("insp.actual")}</span>
            {def.computeFlops > 0 && row(t("insp.compute"), def.computeFlops, bin.compute, (v) => fmtFlops(v, 0))}
            {def.loadW > 0 && row(t("insp.power"), def.loadW, 1 / bin.efficiency, (v) => fmtW(v), true)}
            {def.heatW > 0 && row(t("insp.heat"), def.heatW, 1 / bin.thermal, (v) => fmtW(v), true)}
            {def.overclockable && row(t("insp.stability"), def.stableFreq, bin.stability, (v) => "f" + v.toFixed(2))}
          </div>
          <div style={{ fontSize: 10.5, marginTop: 5, color: q >= 1 ? "var(--green)" : "var(--orange)" }}>{q >= 1 ? t("insp.lottery_win") : t("insp.lottery_loss")} ({(q * 100 - 100 >= 0 ? "+" : "") + (q * 100 - 100).toFixed(1)}%)</div>
        </div>
      )}
      {rt && (
        <>
          <div>
            <div className="kv" style={{ marginBottom: 6 }}>
              <span className="k">{t("insp.temperature")}</span><span className={"v " + (rt.tempC >= def.thermal.critical ? "bad" : rt.tempC >= def.thermal.warning ? "warn" : "")}>{fmtTemp(rt.tempC)} · ×{rt.thermalFactor.toFixed(2)}</span>
            </div>
            <div className="thermo"><i style={{ left: tpos * 100 + "%" }} /></div>
            <div style={{ fontSize: 9.5, color: "var(--faint)", marginTop: 4 }}>{t("insp.zones", { n: def.thermal.normal, w: def.thermal.warning, c: def.thermal.critical, s: def.thermal.shutdown })}</div>
          </div>
          <div className="kv">
            <span className="k">{t("insp.status")}</span><span className="v">{t("limit." + rt.limit)}</span>
            <span className="k">{t("insp.power")}</span><span className="v">{fmtW(rt.deliveredW)} / {fmtW(rt.requestedW)}</span>
            <span className="k">{t("insp.heat")}</span><span className="v">{fmtW(rt.heatW)}</span>
            {def.computeFlops > 0 && <><span className="k">{t("insp.compute")}</span><span className="v">{fmtFlops(rt.theoreticalFlops)}</span></>}
            {def.memoryBytes > 0 && <><span className="k">{t("insp.memory")}</span><span className="v">{fmtBytes(def.memoryBytes)} · {fmtBytes(def.bandwidthBps)}/s</span></>}
            {def.precisionDigits > 0 && <><span className="k">{t("insp.precision")}</span><span className="v">{t("tasks.digits", { n: def.precisionDigits })}</span></>}
            {def.supplyW > 0 && <><span className="k">{t("insp.supply")}</span><span className="v">{fmtW(def.supplyW)}</span></>}
            {def.fanStrength > 0 && def.extractionW === 0 && <><span className="k">Airflow</span><span className="v">{t("insp.airflow", { r: def.fanRange })}</span></>}
            {def.extractionW > 0 && <><span className="k">Extraction</span><span className="v">{t("insp.extraction", { w: fmtW(def.extractionW) })}</span></>}
            {def.overclockable && <><span className="k">{t("insp.retry")}</span><span className="v">{fmtPct(rt.retryRate, 1)}</span></>}
            <span className="k">{t("insp.age")}</span><span className="v">{fmtDuration((live?.ageTicks ?? 0) / 10)}</span>
          </div>
        </>
      )}
      {cl && (
        <>
          <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => c.select({ kind: "cluster", id: cl.id })}>
            <span style={{ width: 10, height: 10, background: clusterColor(c, cl.id), display: "inline-block", clipPath: "polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)" }} /> {t("insp.cluster", { x: cl.label })} →
          </button>
        </>
      )}
    </div>
  );
}

export function InspectorPanel() {
  const c = useClient();
  const sel = c.ui.selection;
  const cl = sel?.kind === "cluster" ? c.game.clusterById(sel.id) : undefined;
  return (
    <section className="panel" data-tut="inspector">
      <div className="panel-title"><span className="tick" style={{ background: "var(--violet)" }} />{t("insp.title")}<span className="spacer" />{sel && <button className="xbtn" aria-label={t("common.close")} onClick={() => c.select(null)}><I.x /></button>}</div>
      {!sel && <QuickClusters />}
      {sel?.kind === "module" && <ModuleInspector id={sel.id} />}
      {sel?.kind === "cluster" && (cl ? <ClusterInspector cl={cl} /> : <div className="insp" style={{ color: "var(--faint)" }}>{t("insp.none")}</div>)}
    </section>
  );
}

function QuickClusters() {
  const c = useClient();
  const cls = c.state.facility.clusters.filter((x) => x.moduleIds.length > 1);
  return (
    <div className="insp">
      <div style={{ color: "var(--faint)", fontSize: 11 }}>{t("insp.none")}</div>
      {cls.map((cl) => (
        <button key={cl.id} className="btn sm" style={{ justifyContent: "flex-start" }} onClick={() => c.select({ kind: "cluster", id: cl.id })}>
          <span style={{ width: 10, height: 10, background: clusterColor(c, cl.id), display: "inline-block", clipPath: "polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)" }} />
          {t("insp.cluster", { x: cl.label })} · {fmtFlops(cl.available)} · {cl.valid ? "✓" : "✕"}
        </button>
      ))}
    </div>
  );
}

export function RightStack() {
  const c = useClient();
  const focus = !!c.ui.selection;
  return (
    <aside className="right">
      <TasksPanel />
      {focus && <InspectorPanel />}
      <TelemetryPanel />
      {!focus && <InspectorPanel />}
    </aside>
  );
}
