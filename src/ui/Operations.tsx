import { useState } from "react";
import { t, taskName, resName, getLang } from "../i18n";
import { BENCHMARK_MAP, TASK_MAP } from "../sim/content";
import { fmtBytes, fmtCash, fmtDuration, fmtFlops, fmtPct, fmtTemp, fmtNum, fmtOps } from "../sim/format";
import type { ClusterInfo } from "../sim/types";
import { bestSetting } from "../sim/quantum";
import { TRAFFIC } from "../sim/traffic";
import { useClient } from "./hooks";
import { I } from "./icons";
import { TagChip } from "./widgets";
import { clusterColor, clusterIssues, TaskGlyph } from "./Panels";

export function Operations() {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const full = c.has("research"); // until the first delivery the board shows only what can be accepted
  const offers = s.tasks.offers.filter((id) => full || !c.game.taskLockReason(id)).sort((a, b) => (c.game.taskLockReason(a) ? 1 : 0) - (c.game.taskLockReason(b) ? 1 : 0) || TASK_MAP[a].sort - TASK_MAP[b].sort);
  const warming = Object.values(s.facility.live.modules).some((m) => m.status === "starting");
  const slotsFull = c.game.activeTasks().length >= s.tasks.slots;
  const clusters = s.facility.clusters.filter((x) => x.moduleIds.length > 1 || x.valid);
  const ready = clusters.filter((x) => x.valid);
  const [picks, setPicks] = useState<Record<string, string>>({}); // contract -> cluster chosen by hand
  return (
    <div className="workspace">
      <div className="ws-head">
        <div>
          <div className="kick">{t("rail.operations")}</div>
          <h1>{t("tasks.offers")}</h1>
        </div>
        <div className="grow" />
        <span style={{ color: "var(--dim)", fontSize: 11 }}>{t("tasks.slots", { n: c.game.activeTasks().length, m: s.tasks.slots })} · REP {s.campaign.reputation.toFixed(1)}</span>
      </div>
      <div className="offers">
        {offers.map((id) => {
          const d = TASK_MAP[id];
          const lock = c.game.taskLockReason(id);
          const reward = c.game.taskReward(id);
          const own = ready.find((x) => x.id === picks[id]);
          const pr = c.game.predictTask(id, own?.id);
          const total = d.phases.reduce((a, p) => a + p.ops, 0);
          const tags = [...new Set(d.phases.flatMap((p) => p.tags))];
          const memMax = Math.max(...d.phases.map((p) => p.memMin));
          const bw = Math.max(...d.phases.map((p) => p.bandwidth));
          const prec = Math.max(...d.phases.map((p) => p.precision));
          const color = d.category === "service" ? "var(--green)" : d.category === "experiment" ? "var(--violet)" : "var(--cyan)";
          return (
            <div key={id} className={"offer" + (lock ? " locked" : "")} style={{ ["--k" as string]: color }} data-tut={"offer-" + id}>
              <div className="hd">
                <div>
                  <div className="kind">{t("tasks." + d.category)}{d.repeatable ? " · " + t("tasks.repeatable").toUpperCase() : ""}</div>
                  <div className="nm">{taskName(id)}</div>
                </div>
                <TaskGlyph cat={d.category} color={d.category === "service" ? "#6dff9c" : d.category === "experiment" ? "#b07cff" : "#4fd8ff"} />
              </div>
              <div className="desc">{t("taskd." + id)}</div>
              <div className="tags">{tags.map((tg) => <TagChip key={tg} tag={tg} />)}</div>
              <div className="grid">
                {d.category === "service" ? (
                  <><span className="k">{t("tasks.payout")}</span><span className="v">{t("tasks.per_window", { p: fmtCash(d.windowPay, lang), s: d.windowSec })}</span>
                    <span className="k">SLA</span><span className="v">{fmtFlops(d.slaFlops)}</span></>
                ) : (
                  <><span className="k">{t("tasks.ops")}</span><span className="v">{fmtOps(total)}{d.phases.length > 1 ? ` · ${d.phases.length}×` : ""}</span>
                    <span className="k">{t("tasks.deadline", { t: "" }).trim()}</span><span className="v">{d.deadlineSec ? fmtDuration(d.deadlineSec) : "—"}</span></>
                )}
                <span className="k">{t("tasks.memory")}</span><span className="v">≥ {fmtBytes(memMax)}</span>
                <span className="k">{t("tasks.bandwidth")}</span><span className="v">{fmtBytes(bw)}/s</span>
                {d.phases.some((p) => p.data) && <><span className="k">{t("tasks.data")}</span><span className="v">{t("feed.rate", { x: fmtNum(Math.round((Math.max(...d.phases.map((p) => p.data)) * (pr.breakdown.theoretical || 40000)) / 100) * 100, 0, lang) })}{d.phases.some((p) => p.random) ? " · " + t("tasks.random") : ""}</span></>}
                {d.wave > 0 && <><span className="k">{t("tasks.wave")}</span><span className="v">{t("tasks.wave_v", { lo: fmtFlops(d.slaFlops * (1 - d.wave * (1 - TRAFFIC.night)), 0), hi: fmtFlops(d.slaFlops, 0) })}</span></>}
                {d.phases.some((p) => p.reads) && <><span className="k">{t("tasks.habit")}</span><span className="v">{d.phases.map((p) => t("tasks.keeps", { p: fmtPct(p.locality), size: fmtBytes(p.working) })).join(" · ")}</span></>}
                {d.phases.some((p) => p.sync) && <><span className="k">{t("tasks.sync")}</span><span className="v">{d.phases.map((p) => t("tasks.sync_" + (p.sync < 0.07 ? 0 : p.sync < 0.15 ? 1 : 2))).join(" · ")}</span></>}
                {d.phases.some((p) => p.circuit) && <><span className="k">{t("tasks.circuit")}</span><span className="v" style={{ color: "var(--cyan)" }}>{d.phases.map((p) => t("tasks.circuit_v", { x: p.circuit })).join(" · ")}</span></>}
                {d.phases.some((p) => p.math) && <><span className="k">{t("tasks.realnumbers")}</span><span className="v">{d.phases.map((p) => fmtPct(p.math)).join(" · ")}</span></>}
                {prec > 0 && <><span className="k">{t("tasks.precision")}</span><span className="v">{t("tasks.digits", { n: prec })}</span></>}
                <span className="k">RD · REP</span><span className="v">+{d.category === "service" ? d.windowRd + "/min" : reward.rd} · {d.rep >= 0 ? "+" : ""}{d.rep}</span>
                {d.evidence.length > 0 && <><span className="k">{t("tasks.evidence")}</span><span className="v" style={{ color: "var(--violet)" }}>{d.evidence.map((e) => t("evidence." + e)).join(", ")}</span></>}
                {d.abandonPenalty > 0 && <><span className="k">{t("tasks.penalty")}</span><span className="v">{fmtCash(d.abandonPenalty, lang)}</span></>}
              </div>
              {!lock && (
                <div className="fit">
                  {ready.length > 1 && <ClusterPicker id={id} list={ready} value={pr.cluster?.id} onPick={(x) => setPicks({ ...picks, [id]: x })} />}
                  {pr.cluster ? <div>{ready.length > 1 ? t("tasks.expect") : t("tasks.fit", { c: pr.cluster.label })}: <b style={{ color: "var(--cyan)" }}>{fmtFlops(pr.useful)}</b>{pr.etaSec !== null ? " · " + fmtDuration(pr.etaSec) : ""}</div> : <div className="w">{t(warming ? "warn.warming" : "warn.no-cluster")}</div>}
                  {pr.margin !== null && (pr.margin >= 0 ? <div className="g">{t("tasks.margin_ok", { t: fmtDuration(pr.margin) })}</div> : <div className="w">{t("tasks.margin_bad", { t: fmtDuration(-pr.margin) })}</div>)}
                  {pr.boostGain > 0 && <div className="w">⚡ {t("tasks.boost_hint", { p: pr.boostGain })}</div>}
                  {pr.cluster && d.phases.some((p) => p.circuit) && !c.game.hasFeature("compiler") && <div style={{ color: "var(--dim)" }}>{d.phases.map((p) => { const b = bestSetting(c.game, pr.cluster!, p.circuit); return t(b.correct ? "tasks.cut_fix" : b.pieces > 1 ? "tasks.cut" : "tasks.uncut", { n: b.pieces }); }).join(" · ")}</div>}
                  {pr.warnings.filter((w) => w !== "deadline-risk" && w !== "no-cluster").map((w) => <div key={w} className="w">⚠ {t("warn." + w)}</div>)}
                </div>
              )}
              <div className="actions">
                {d.category !== "service" && <span className="pay">{fmtCash(reward.payout, lang)}{reward.factor < 1 && <small title={t("tasks.repeat_hint")}> ×{reward.factor.toFixed(2)}</small>}</span>}
                <span style={{ flex: 1 }} />
                {lock ? (
                  <span className="lockr"><I.lock /> {lock === "year" ? t("reason.year") + " · " + d.year : lock === "reputation" ? t("reason.reputation") + " · " + d.repRequired : lock === "prereq-task" ? taskName(d.prereqTasks[0]) : resName(d.prereqResearch[0] ?? "")}</span>
                ) : (
                  <button className="btn primary" disabled={slotsFull} onClick={() => c.cmd(c.game.acceptTask(id, pr.cluster?.id))}>{slotsFull ? t("reason.no-slot") : ready.length > 1 && pr.cluster ? t("tasks.accept_on", { x: pr.cluster.label }) : t("common.accept")}</button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!full ? <div className="empty more">{t("ops.more_later")}</div> : <>
      <div className="section-title">{t("ops.clusters")}</div>
      {clusters.length === 0 ? <div className="empty">{t("ops.no_clusters")}</div> : (
        <div className="clusters">
          {clusters.map((cl) => {
            const prof = c.game.clusterProfile(cl.id);
            const tasks = c.game.activeTasks().filter((x) => x.clusterId === cl.id);
            return (
              <div key={cl.id} className="ccard">
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <div className="hex" style={{ background: cl.valid ? clusterColor(c, cl.id) : "#555" }}>{cl.label}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: "var(--display)", fontWeight: 700 }}>{t("insp.cluster", { x: cl.label })}</div>
                    <div style={{ fontSize: 10.5, color: "var(--dim)" }}>{t("insp.cluster_modules", { n: cl.moduleIds.length })} · {prof ? t("insp.oc." + prof.profile) : "—"}</div>
                  </div>
                  <div style={{ fontFamily: "var(--display)", color: "var(--cyan)", fontSize: 16 }}>{fmtFlops(cl.available)}</div>
                </div>
                {clusterIssues(c, cl).map((i) => <div key={i} className="alert bad"><I.warn /> {i}</div>)}
                <div className="kv">
                  <span className="k">{t("insp.memory")} · BW</span><span className="v">{fmtBytes(cl.memoryBytes)} · {fmtBytes(cl.bandwidthBps)}/s</span>
                  <span className="k">{t("insp.latency")} · {t("insp.precision")}</span><span className="v">{cl.latencyUs.toFixed(0)} µs · {cl.precision}d</span>
                  <span className="k">{t("insp.temperature")}</span><span className="v">{fmtTemp(cl.maxTempC)}</span>
                  <span className="k">{t("tasks.title")}</span><span className="v">{tasks.map((x) => taskName(x.defId)).join(", ") || "—"}</span>
                </div>
                <button className="btn sm" onClick={() => { c.setWorkspace("overview"); c.select({ kind: "cluster", id: cl.id }); }}>{t("insp.select_cluster")}</button>
              </div>
            );
          })}
        </div>
      )}

      <div className="section-title">{t("ops.benchmarks")}</div>
      <div style={{ fontSize: 11, color: "var(--dim)", marginBottom: 10 }}>{t("ops.bench_note")}</div>
      <div className="certs">
        {c.game.era.benchmarks.map((b) => <CertCard key={b.id} id={b.id} />)}
      </div>
      </>}
    </div>
  );
}

/** Where the contract will run, with the output each cluster would reach on it. The best fit is chosen until the player decides. */
function ClusterPicker({ id, list, value, onPick }: { id: string; list: ClusterInfo[]; value: string | undefined; onPick: (id: string) => void }) {
  const c = useClient();
  return (
    <div className="cpick" role="radiogroup" aria-label={t("tasks.run_on")}>
      <span>{t("tasks.run_on")}</span>
      {list.map((x) => {
        const p = c.game.predictTask(id, x.id), jobs = c.game.activeTasks().filter((k) => k.clusterId === x.id).map((k) => taskName(k.defId));
        return (
          <button key={x.id} role="radio" aria-checked={x.id === value} className={x.id === value ? "on" : ""} style={{ ["--c" as string]: clusterColor(c, x.id) }} title={jobs.length ? t("tasks.also_runs", { x: jobs.join(", ") }) : t("tasks.is_free")} onClick={() => onPick(x.id)}>
            <b>{x.label}</b><i className={p.warnings.length ? "w" : ""}>{p.useful > 0 ? fmtFlops(p.useful, 1) : "—"}</i>
          </button>
        );
      })}
    </div>
  );
}

function CertCard({ id }: { id: string }) {
  const c = useClient();
  const s = c.state;
  const d = BENCHMARK_MAP[id];
  const best = s.benchmarks.best[id];
  const lock = c.game.benchmarkLock(id);
  const valid = s.facility.clusters.filter((x) => x.valid);
  const [cl, setCl] = useState<string>("");
  const pick = valid.find((x) => x.id === cl) ?? valid.slice().sort((a, b) => b.available - a.available)[0];
  const running = s.benchmarks.active?.benchmarkId === id;
  const busy = !!s.benchmarks.active;
  const ok = (cond: boolean) => (best?.passed || cond ? "ok" : "");
  return (
    <div className="cert">
      {best && <div className={"stamp" + (best.passed ? " anim" : " no")}>{best.passed ? t("ops.certified") : t("ops.not_certified")}</div>}
      <div style={{ fontFamily: "var(--display)", fontSize: 9.5, letterSpacing: "0.3em", color: "var(--brass)" }}>CERTIFICATE · {t("ops.duration", { s: d.durationSec })}</div>
      <div className="ttl">{t("bench." + id)}</div>
      <div style={{ fontSize: 11, color: "var(--dim)", marginTop: 4 }}>{t("benchd." + id)}</div>
      <div className="req">
        <div className={ok(!!best && best.avgFlops >= d.minAvgFlops)}>{t("ops.req.avg", { f: fmtFlops(d.minAvgFlops) })}</div>
        <div className={ok(!!best && best.validRate >= d.minValid)}>{t("ops.req.valid", { p: fmtPct(d.minValid) })}</div>
        <div className={ok(!!best && best.retryRate <= d.maxRetry)}>{t("ops.req.retry", { p: fmtPct(d.maxRetry) })}</div>
        {d.maxTempC < 500 && <div className={ok(!!best && best.maxTempC <= d.maxTempC)}>{t("ops.req.temp", { t: fmtTemp(d.maxTempC) })}</div>}
        {d.maxJoule > 0 && <div className={ok(!!best && best.avgPowerW <= d.maxJoule * best.avgFlops)}>{t("ops.req.energy", { x: Math.round(d.maxJoule * 1000) })}</div>}
        <div className={ok(!!best && !best.shutdown)}>{t("ops.req.shutdown")}</div>
      </div>
      {best && <div style={{ fontSize: 10.5, color: "var(--dim)", marginBottom: 8 }}>{t("ops.best", { f: fmtFlops(best.avgFlops), t: fmtTemp(best.maxTempC), p: best.profile })}{!best.passed && best.failures.length ? " — " + best.failures.map((f) => t("ops.fail." + f)).join(", ") : ""}</div>}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {lock ? <span className="lockr" style={{ color: "var(--violet)", fontSize: 11 }}><I.lock /> {t("reason.feature")}</span> : running ? (
          <span style={{ color: "var(--cyan)", fontSize: 11 }}>{t("ops.running", { p: Math.round((s.benchmarks.active!.ticks / (d.durationSec * 10)) * 100) })}</span>
        ) : (
          <>
            <select value={pick?.id ?? ""} onChange={(e) => setCl(e.target.value)} style={{ background: "#0d0b08", border: "1px solid var(--line)", color: "var(--text)", height: 30, borderRadius: 4 }}>
              {valid.map((x) => <option key={x.id} value={x.id}>{t("common.cluster", { x: x.label })} · {fmtFlops(x.available)}</option>)}
            </select>
            <button className="btn cyan" disabled={!pick || busy} onClick={() => pick && c.cmd(c.game.startBenchmark(id, pick.id))}>{t("common.start")}</button>
          </>
        )}
      </div>
    </div>
  );
}
