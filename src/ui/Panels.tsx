import { Fragment, useState, type ReactNode } from "react";
import { t, modName, taskName, resName, getLang } from "../i18n";
import { MODULE_MAP, RESEARCH_MAP, TASK_MAP } from "../sim/content";
import { fmtBytes, fmtCash, fmtDuration, fmtFlops, fmtPct, fmtTemp, fmtW } from "../sim/format";
import type { BreakdownFactor, ClusterInfo, ComputeBreakdown, TaskInstance } from "../sim/types";
import { isGuarded } from "../sim/tutorial";
import { readerState } from "../sim/feed";
import { demandOf } from "../sim/traffic";
import { feedSpecs } from "./Console";
import { useClient, useThumbs } from "./hooks";
import { I } from "./icons";
import { Bar, Spark, TagChip, Thumb } from "./widgets";
import type { GameClient, PanelId } from "../app/client";
import { CLUSTER_COLORS } from "../render/GridView";

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
export const clusterColor = (c: GameClient, id: string) => hex(CLUSTER_COLORS[Math.max(0, c.state.facility.clusters.findIndex((x) => x.id === id)) % CLUSTER_COLORS.length]);

export function TaskGlyph({ cat, color }: { cat: string; color: string }) {
  return cat === "service" ? <I.service color={color} /> : cat === "experiment" ? <I.flask color={color} /> : <I.task color={color} />;
}

/** What keeps a cluster from running. A machine that is only warming up or restarting is not reported as missing parts. */
export function clusterIssues(c: GameClient, cl: ClusterInfo): string[] {
  const halt = c.game.clusterHalt(cl.id);
  return halt === "warming" || halt === "down" ? [t("blocked." + halt)] : cl.issues.map((i) => t("issue." + i));
}

/** One line to follow, one click for the controls. */
function TaskCard({ task, idx, slim }: { task: TaskInstance; idx: number; slim: boolean }) {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const def = TASK_MAP[task.defId];
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const service = def.category === "service";
  const phase = def.phases[task.phase];
  const total = def.phases.reduce((a, p) => a + p.ops, 0);
  const done = def.phases.slice(0, task.phase).reduce((a, p) => a + p.ops, 0) + task.phaseOps;
  const pct = service ? (s.tick - task.windowStart) / (def.windowSec * 10) : done / total;
  const quality = task.phaseOps / Math.max(1, s.tick - task.windowStart);
  const left = task.deadlineTick !== null ? (task.deadlineTick - s.tick) / 10 : null;
  const color = service ? "#6dff9c" : def.category === "experiment" ? "#b07cff" : "#4fd8ff";
  const clusters = s.facility.clusters.filter((x) => x.moduleIds.length > 1 || x.valid);
  const expanded = open && !slim;
  const halt = task.clusterId ? c.game.clusterHalt(task.clusterId) : null;
  return (
    <div className={"task" + (task.atRisk ? " risk" : "") + (task.status === "hold" ? " hold" : "") + (slim ? " slim" : "")} data-tut={"task-card-" + idx}>
      <button className="top" aria-expanded={expanded} onClick={() => setOpen(!open)}>
        <TaskGlyph cat={def.category} color={color} />
        <span className="name">{taskName(def.id)}</span>
        <span className="pct">{service ? fmtPct(quality) : fmtPct(pct)}</span>
        {!slim && <span className="chev">{expanded ? "▾" : "▸"}</span>}
      </button>
      <Bar value={pct} className={service ? "" : def.category === "experiment" ? "violet" : "cyan"} />
      {!slim && (service ? (
        <div className="line"><span>{def.wave ? `${t("tasks.wave")} ${fmtFlops(demandOf(c.game, def), 1)}` : `SLA ${fmtFlops(def.slaFlops)}`}</span><b className={task.delivered >= (def.wave ? demandOf(c.game, def) * 0.985 : def.slaFlops) ? "ok" : "bad"}>{fmtFlops(task.delivered)}</b></div>
      ) : (
        <div className="line">
          <span className={task.atRisk ? "bad" : ""}>{task.etaTicks !== null ? t("tasks.eta", { t: fmtDuration(task.etaTicks / 10) }) : t("limit.idle")}</span>
          {left !== null && <b className={task.atRisk ? "bad" : ""}>{task.atRisk ? "⚠ " : ""}{t("tasks.deadline", { t: fmtDuration(left) })}</b>}
        </div>
      ))}
      {task.blocked && task.blocked !== "hold" && <div className="blocked"><I.warn /> {t("blocked." + (halt === "warming" || halt === "down" ? halt : task.blocked))}</div>}
      {expanded && (
        <>
          <div className="tags">{phase.tags.map((tg) => <TagChip key={tg} tag={tg} />)}</div>
          {service
            ? <div className="line"><span>{t("tasks.window", { p: Math.round(quality * 100), n: task.windowsPaid, m: task.windowsMissed })}</span><b className="ok">{fmtCash(task.earned, lang)}</b></div>
            : <div className="line"><span>{fmtFlops(task.delivered)}{def.phases.length > 1 ? " · " + t("tasks.phase", { n: task.phase + 1, m: def.phases.length }) : ""}</span><b className="ok">{fmtCash(c.game.taskReward(def.id).payout, lang)}</b></div>}
          <div className="ctrls">
            <select value={task.clusterId ?? ""} onChange={(e) => c.cmd(c.game.allocateTask(task.id, e.target.value || null))} title={t("tasks.cluster")}>
              {!task.clusterId && <option value="">—</option>}
              {clusters.map((cl) => <option key={cl.id} value={cl.id}>{t("common.cluster", { x: cl.label })}</option>)}
            </select>
            {service ? <span className="share">{fmtPct(task.share)}</span> : (
              <label title={t("tasks.priority")}><span>{t("tasks.priority")}</span><input className="slider" type="range" min={0.1} max={1} step={0.05} value={task.weight} onChange={(e) => c.cmd(c.game.allocateTask(task.id, task.clusterId, Number(e.target.value)))} /></label>
            )}
          </div>
          {!isGuarded(c.game, task) && <div className="ctrls">
            <button className="btn sm" onClick={() => c.cmd(c.game.setTaskHold(task.id, task.status !== "hold"), "click")}>{task.status === "hold" ? t("tasks.resume") : t("tasks.hold")}</button>
            {!confirm ? <button className="btn sm ghost" onClick={() => setConfirm(true)}>{t("tasks.abandon")}</button>
              : <button className="btn sm danger" onClick={() => { c.cmd(c.game.abandonTask(task.id), "remove"); setConfirm(false); }}>{t("tasks.abandon_yes", { p: fmtCash(def.abandonPenalty, lang) })}</button>}
          </div>}
        </>
      )}
    </div>
  );
}

/** Running work. With nothing running it is a single line. */
export function TasksPanel({ slim = false }: { slim?: boolean }) {
  const c = useClient();
  const s = c.state;
  const active = c.game.activeTasks();
  const board = () => c.setWorkspace("operations");
  if (!active.length && !s.research.active) {
    return <div className="dock-line" data-tut="tasks-panel"><span>{t("tasks.none")}</span><button className="linkbtn" onClick={board}>{t("tasks.board")}<kbd>O</kbd></button></div>;
  }
  return (
    <section className={"tasks" + (slim ? " slim" : "")} data-tut="tasks-panel">
      {active.map((tk, i) => <TaskCard key={tk.id} task={tk} idx={i} slim={slim} />)}
      {s.research.active && <ResearchMini slim={slim} />}
      {!slim && active.length < s.tasks.slots && c.has("research") && <button className="slotfree" onClick={board}>{t("tasks.slot_free")}<kbd>O</kbd></button>}
    </section>
  );
}

function ResearchMini({ slim }: { slim: boolean }) {
  const c = useClient();
  const a = c.state.research.active!;
  const def = RESEARCH_MAP[a.id];
  const d = c.state.research.delivered;
  return (
    <div className={"task research" + (slim ? " slim" : "")} data-tut="research-mini">
      <button className="top" onClick={() => c.setWorkspace("research")}>
        <I.flask color="#b07cff" />
        <span className="name">{resName(a.id)}</span>
        <span className="pct">{fmtPct(a.progress / def.ops)}</span>
        {!slim && <span className="chev">▸</span>}
      </button>
      <Bar value={a.progress / def.ops} className="violet" />
      {!slim && <div className="line"><span>{d > 0 ? t("tasks.eta", { t: fmtDuration((def.ops - a.progress) / d) }) : t("limit.idle")}</span><b>{t("res.share", { p: fmtPct(a.share) })}</b></div>}
    </div>
  );
}

// ---------- dock panels ----------

/** A drawer of the dock. Closed, it is one line with the reading that matters. */
export function Panel({ id, title, color, summary, tone, children }: { id: PanelId; title: string; color: string; summary: ReactNode; tone?: string; children: ReactNode }) {
  const c = useClient();
  const pinned = c.settings.pinned.includes(id);
  const open = pinned || c.ui.panel === id;
  const fresh = !open && c.ui.fresh.includes(id);
  return (
    <section className={"drawer" + (open ? " open" : "")} style={{ ["--p" as string]: color }} data-tut={"panel-" + id}>
      <div className="drawer-h">
        <button className="drawer-t" aria-expanded={open} onClick={() => c.togglePanel(id)}>
          <i className="tick" /><b>{title}</b>
          {fresh ? <em className="new">{t("unlock.new")}</em> : <span className="sum" style={tone ? { color: tone } : undefined}>{summary}</span>}
          <span className="chev">{open ? "▾" : "▸"}</span>
        </button>
        {open && <button className={"pin" + (pinned ? " on" : "")} aria-pressed={pinned} title={t(pinned ? "dock.unpin" : "dock.pin")} onClick={() => c.pinPanel(id)}><I.pin /></button>}
      </div>
      {open && <div className="drawer-b">{children}</div>}
    </section>
  );
}

// ---------- telemetry ----------

const LOSS_COLORS: Record<string, string> = { power: "#ff7a1a", thermal: "#ff4b3b", memory: "#b07cff", feed: "#ff5c48", cache: "#ff7a5a", math: "#e8c060", interconnect: "#3aa7c8", suitability: "#a3927a", stability: "#ffb000", precision: "#e07ab8", research: "#7d5fd0" };

/** One bar per running cluster: what arrives, and where the rest went. */
function LossBar({ cl }: { cl: ClusterInfo }) {
  const c = useClient();
  const b = c.game.activeTasks().find((x) => x.clusterId === cl.id && x.breakdown && x.status === "active")?.breakdown;
  if (!b || b.theoretical <= 0) return null;
  const total = Math.max(b.theoretical, b.useful);
  const shown = b.losses.filter((l) => l.lost > total * 0.004);
  return (
    <button className="lossbar" onClick={() => c.select({ kind: "cluster", id: cl.id })} title={t("factor.explain")}>
      <span className="lb-head"><b>{fmtFlops(b.useful)}</b><i>{b.useful > b.theoretical * 1.005 ? t("desk.bonus_short", { p: fmtPct(b.useful / b.theoretical - 1) }) : t("desk.of", { x: fmtFlops(b.theoretical) })}</i></span>
      <span className="lb-track"><i style={{ width: (b.useful / total) * 100 + "%", background: "linear-gradient(180deg,#a5eeff,#2fa6cc)" }} />{shown.map((l) => <i key={l.factor} style={{ width: (l.lost / total) * 100 + "%", background: `repeating-linear-gradient(-45deg, ${LOSS_COLORS[l.factor]} 0 4px, ${LOSS_COLORS[l.factor]}88 4px 8px)` }} />)}</span>
      <span className="lb-key">{shown.length ? shown.slice(0, 4).map((l) => <em key={l.factor}><u style={{ background: LOSS_COLORS[l.factor] }} />{t("factor." + l.factor)} −{fmtPct(l.lost / total)}</em>) : <em>{t("tel.no_bottleneck")}</em>}</span>
    </button>
  );
}

export function TelemetryPanel() {
  const c = useClient();
  const s = c.state, f = s.facility;
  const lang = getLang();
  const tel = s.telemetry.slice(-180);
  const detail = c.ui.telemetryDetail;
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
  const idle = bn?.factor === "idle";
  const halt = bn?.clusterId ? c.game.clusterHalt(bn.clusterId) : null;
  const cause = halt === "warming" || halt === "down" ? t("blocked." + halt) : bn && !idle ? (t("factor." + bn.factor) !== "factor." + bn.factor ? t("factor." + bn.factor) : t("blocked." + bn.factor)) : null;
  const summary = alerts.length ? alerts[0].text : idle ? t("limit.idle") : cause ? t("tel.limited", { x: cause }) : t("tel.no_alerts");
  const tone = alerts.length ? (alerts[0].cls ? "#ff8a80" : "#ffa45c") : idle ? undefined : cause ? "#ffc08a" : "var(--green)";
  return (
    <Panel id="telemetry" title={t("tel.title")} color="var(--cyan)" summary={summary} tone={tone}>
      <div className="tel">
        {alerts.slice(0, 4).map((a, i) => <div key={i} className={"alert " + a.cls}><I.warn /> {a.text}</div>)}
        {f.clusters.map((cl) => <LossBar key={cl.id} cl={cl} />)}
        {tel.length > 1 && (
          <>
            <div className="tel-row"><span className="k">{t("tel.useful")}</span><span className="v" style={{ color: "var(--cyan)" }}>{fmtFlops(f.usefulTotal)}</span>
              <Spark data={tel.map((p) => p.useful)} ref2={tel.map((p) => p.theoretical)} ref2color="rgba(79,216,255,0.35)" color="#4fd8ff" /></div>
            <div className="tel-row"><span className="k">{t("tel.power")}</span><span className="v" style={{ color: "var(--orange)" }}>{fmtW(f.deliveredW)} / {fmtW(f.supplyW)}</span>
              <Spark data={tel.map((p) => p.powerW)} ref2={tel.map((p) => p.capW)} ref2color="rgba(255,59,59,0.5)" color="#ff7a1a" /></div>
            <div className="tel-row"><span className="k">{t("tel.temp")}</span><span className="v">{fmtTemp(tel[tel.length - 1].maxT)} / {fmtTemp(tel[tel.length - 1].avgT)}</span>
              <Spark data={tel.map((p) => p.maxT)} ref2={tel.map((p) => p.avgT)} ref2color="rgba(255,210,122,0.4)" color="#ff5a3a" min={20} /></div>
          </>
        )}
        {detail && (
          <>
            {tel.length > 1 && <div className="tel-row"><span className="k">{t("tel.retry")}</span><span className="v">{fmtPct(tel[tel.length - 1].retry, 1)}</span>
              <Spark data={tel.map((p) => p.retry)} color="#b07cff" /></div>}
            <div className="kv">
              <span className="k">{t("tel.room")}</span><span className="v">{fmtTemp(f.roomTempC)}</span>
              <span className="k">{t("tel.extraction")}</span><span className={"v " + (f.totalHeatW > f.extractionW ? "bad" : "")}>{fmtW(f.totalHeatW)} / {fmtW(f.extractionW)}</span>
              <span className="k">{t("tel.opcost")}</span><span className="v">{fmtCash(s.economy.opCostPerMin, lang, 1)}{t("common.per_min")}</span>
              <span className="k">{t("tel.income")}</span><span className={"v " + (s.economy.incomePerMin >= 0 ? "good" : "bad")}>{fmtCash(s.economy.incomePerMin, lang)}{t("common.per_min")}</span>
            </div>
          </>
        )}
        <button className="linkbtn" onClick={() => { c.ui.telemetryDetail = !detail; c.notify(); }}>{t(detail ? "tel.less" : "tel.more")}</button>
      </div>
    </Panel>
  );
}

// ---------- inspector ----------

const ORDER: BreakdownFactor[] = ["power", "thermal", "memory", "feed", "math", "cache", "sync", "valid", "spare", "keeps", "interconnect", "suitability", "stability", "precision", "research"];

export function Waterfall({ b, highlight }: { b: ComputeBreakdown; highlight?: string | null }) {
  const [explain, setExplain] = useState(false);
  const max = Math.max(b.theoretical, b.theoretical * Math.max(1, b.factors.suitability));
  let v = b.theoretical;
  const kind = useClient().game.era.signature;
  const rows = ORDER.filter((k) => (k === "feed" ? kind === "feed" : k === "cache" || k === "math" ? kind === "cache" : k === "sync" ? kind === "sync" : k === "valid" || k === "spare" || k === "keeps" ? kind === "coherence" : k === "precision" ? kind !== "coherence" : true)).map((k) => {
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
      {cl.issues.length > 0 && <div className="issues">{clusterIssues(c, cl).map((i) => <div key={i} className="alert bad"><I.warn /> {i}</div>)}</div>}
      <div className="kv">
        <span className="k">{t("factor.theoretical")}</span><span className="v">{fmtFlops(cl.theoretical)}</span>
        <span className="k">{t("insp.compute")} (P·T·S)</span><span className="v" style={{ color: "var(--cyan)" }}>{fmtFlops(cl.available)}</span>
        <span className="k">{t("insp.memory")}</span><span className="v">{fmtBytes(cl.memoryBytes)}</span>
        <span className="k">{t("insp.bandwidth")}</span><span className="v">{fmtBytes(cl.bandwidthBps)}/s</span>
        <span className="k">{t("insp.latency")}</span><span className="v">{cl.latencyUs.toFixed(0)} µs</span>
        <span className="k">{t("insp.precision")}</span><span className="v">{t("tasks.digits", { n: cl.precision })}</span>
        <span className="k">I/O</span><span className="v">{cl.hasIo ? "✓" : "—"}</span>
        <span className="k">{t("insp.retry")} / {t("insp.invalid")}</span><span className={"v " + (cl.retryRate + cl.invalidRate > 0.05 ? "warn" : "")}>{fmtPct(cl.retryRate, 1)} / {fmtPct(cl.invalidRate, 1)}</span>
        <span className="k">{t("insp.temperature")}</span><span className={"v " + (cl.maxTempC > c.game.era.heat.warning ? "warn" : "")}>{fmtTemp(cl.maxTempC)}</span>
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
  const live = s.facility.live.modules[id], reader = def.reader && live ? readerState(c.game, id) : null;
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
        <Thumb src={thumbs[m.defId]} size={72} />
        <div>
          <div className="nm">{modName(m.defId)}</div>
          <div className="sub"><span className="today">{t("today." + m.defId)}</span> {def.w}×{def.h}{live ? " · " + t("status." + live.status) : " · DRAFT"}</div>
        </div>
      </div>
      <div className="desc">{t("modd." + m.defId)} </div>
      <div className="insp-links"><button className="linkbtn" onClick={() => c.openWiki("module:" + m.defId)}><I.wiki size={14} />{t("wiki.open")}</button><button className="linkbtn" onClick={() => { c.ui.infoLens = id; c.notify(); }}>{t("insp.formula")}<kbd>I</kbd></button></div>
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
      {def.category === "cooling" && def.fanStrength > 0 && <div className="desc">{t(def.extractionW ? "insp.air_hint" : "insp.fan_hint")}</div>}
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
            {feedSpecs(def).map(([k, v]) => <Fragment key={k}><span className="k">{k}</span><span className="v">{v}</span></Fragment>)}
            {reader && <><span className="k">{t("insp.state")}</span><span className={"v " + (reader.now === "loose" ? "bad" : reader.now === "reading" ? "good" : "")}>{t("feed." + reader.now)}{reader.sec > 0 && reader.now !== "ready" ? " · " + t("feed.sec", { n: Math.ceil(reader.sec) }) : ""}</span></>}
            {def.precisionDigits > 0 && <><span className="k">{t("insp.precision")}</span><span className="v">{t("tasks.digits", { n: def.precisionDigits })}</span></>}
            {def.supplyW > 0 && <><span className="k">{t("insp.supply")}</span><span className="v">{fmtW(def.supplyW)}</span></>}
            {def.fanStrength > 0 && def.extractionW === 0 && <><span className="k">Airflow</span><span className="v">{t("insp.airflow", { r: def.fanRange })}</span></>}
            {def.extractionW > 0 && <><span className="k">{t("tel.extraction")}</span><span className={"v " + (s.facility.totalHeatW > s.facility.extractionW ? "bad" : "good")}>{fmtW(s.facility.totalHeatW)} / {fmtW(s.facility.extractionW)}</span></>}
            {def.overclockable && <><span className="k">{t("insp.retry")}</span><span className="v">{fmtPct(rt.retryRate, 1)}</span></>}
            <span className="k">{t("insp.age")}</span><span className="v">{fmtDuration((live?.ageTicks ?? 0) / 10)}</span>
          </div>
        </>
      )}
      {cl && (
        <>
          <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => c.select({ kind: "cluster", id: cl.id })}>
            <span className="hexdot" style={{ background: clusterColor(c, cl.id) }} /> {t("insp.cluster", { x: cl.label })} →
          </button>
        </>
      )}
    </div>
  );
}

export function InspectorPanel() {
  const c = useClient();
  const s = c.state;
  const sel = c.ui.selection;
  const cl = sel?.kind === "cluster" ? c.game.clusterById(sel.id) : undefined;
  const mod = sel?.kind === "module" ? s.facility.live.modules[sel.id] : undefined;
  const clusters = s.facility.clusters.filter((x) => x.moduleIds.length > 1);
  return (
    <Panel id="inspector" title={t("insp.title")} color="var(--violet)" summary={cl ? t("insp.cluster", { x: cl.label }) : mod ? modName(mod.defId) : t("insp.nothing")}>
      {mod && <ModuleInspector id={mod.id} />}
      {cl && <ClusterInspector cl={cl} />}
      {!mod && !cl && (
        <div className="insp">
          <div className="desc">{t("insp.none")}</div>
          {clusters.map((x) => (
            <button key={x.id} className="btn sm" style={{ justifyContent: "flex-start" }} onClick={() => c.select({ kind: "cluster", id: x.id })}>
              <span className="hexdot" style={{ background: clusterColor(c, x.id) }} />{t("insp.cluster", { x: x.label })} · {fmtFlops(x.available)}
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}
