import { useState } from "react";
import { t } from "../i18n";
import { BALANCE } from "../sim/content";
import { fmtFlops, fmtPct } from "../sim/format";
import { INCIDENTS, incidentsUnlocked, strainRate } from "../sim/incidents";
import { dynPower, ocRatios } from "../sim/sim";
import type { ClusterInfo, OcProfile, OcSettings } from "../sim/types";
import { clusterColor } from "./RightStack";
import { useClient } from "./hooks";
import { I } from "./icons";

const PROFILES: OcProfile[] = ["eco", "balanced", "boost", "manual"];
const ENAMEL: Record<OcProfile, string> = { eco: "#3f8f5c", balanced: "#c9921c", boost: "#d6451c", manual: "#7650b4" };
const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + Math.cos((deg * Math.PI) / 180) * r, cy - Math.sin((deg * Math.PI) / 180) * r];

function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const [x0, y0] = polar(cx, cy, r1, a0), [x1, y1] = polar(cx, cy, r1, a1), [x2, y2] = polar(cx, cy, r0, a1), [x3, y3] = polar(cx, cy, r0, a0);
  return `M${x0},${y0} A${r1},${r1} 0 0 0 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 0 1 ${x3},${y3} Z`;
}

/** Engine-room telegraph: the handle is the overclock profile. */
function Telegraph({ active, locked, onPick }: { active: OcProfile; locked: boolean; onPick: (p: OcProfile) => void }) {
  const cx = 130, cy = 122, idx = PROFILES.indexOf(active);
  return (
    <svg className={"telegraph" + (locked ? " locked" : "")} viewBox="0 0 260 146" role="radiogroup" aria-label={t("insp.overclock")}>
      <defs>
        <linearGradient id="tg-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3d899" /><stop offset=".35" stopColor="#b1823f" /><stop offset=".65" stopColor="#7a5627" /><stop offset="1" stopColor="#d3a95c" /></linearGradient>
        <radialGradient id="tg-face" cx=".5" cy="1" r="1"><stop offset="0" stopColor="#cdb98a" /><stop offset=".75" stopColor="#f1e5c6" /><stop offset="1" stopColor="#d8c69a" /></radialGradient>
        <linearGradient id="tg-handle" x1="0" x2="1"><stop offset="0" stopColor="#6d4b20" /><stop offset=".4" stopColor="#ffe6ad" /><stop offset="1" stopColor="#7a5627" /></linearGradient>
      </defs>
      <path d={sector(cx, cy, 0, 118, -8, 188)} fill="url(#tg-brass)" />
      <path d={sector(cx, cy, 24, 110, 0, 180)} fill="url(#tg-face)" stroke="#2a1c0c" strokeWidth="1.5" />
      {PROFILES.map((p, i) => {
        const a1 = 180 - i * 45, a0 = a1 - 45, mid = (a0 + a1) / 2, on = active === p;
        const [lx, ly] = polar(cx, cy, 80, mid);
        return (
          <g key={p} className={"tg-sector" + (on ? " on" : "")} data-tut={"oc-" + p} role="radio" aria-checked={on} tabIndex={locked ? -1 : 0}
            onClick={() => !locked && onPick(p)} onKeyDown={(e) => { if (e.key === "Enter") onPick(p); }}>
            <path d={sector(cx, cy, 26, 108, a0, a1)} fill={ENAMEL[p]} opacity={on ? 0.92 : 0.1} className="tg-fill" />
            <path d={sector(cx, cy, 97, 108, a0, a1)} fill={ENAMEL[p]} />
            <path d={sector(cx, cy, 26, 108, a0, a1)} fill="none" stroke="#2a1c0c" strokeWidth="1" />
            <text x={lx} y={ly} transform={`rotate(${90 - mid} ${lx} ${ly})`} textAnchor="middle" dominantBaseline="middle" className="tg-label" fill={on ? "#fff8e6" : "#33240f"}>{t("insp.oc." + p).toUpperCase()}</text>
          </g>
        );
      })}
      <g className="tg-handle" style={{ transform: `rotate(${-67.5 + idx * 45}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
        <rect x={cx - 4} y={cy - 66} width="8" height="66" rx="3" fill="url(#tg-handle)" stroke="#2a1c0c" strokeWidth="1" />
        <circle cx={cx} cy={cy - 68} r="9.5" fill="#1b1410" stroke="url(#tg-brass)" strokeWidth="2.5" /><circle cx={cx - 3} cy={cy - 71} r="2.6" fill="#fff" opacity=".35" />
      </g>
      <circle cx={cx} cy={cy} r="17" fill="url(#tg-brass)" stroke="#2a1c0c" strokeWidth="1.5" /><circle cx={cx} cy={cy} r="7" fill="#3a2810" />
    </svg>
  );
}

function Gauge({ value, label, read, warn, bad, off, tone }: { value: number; label: string; read: string; warn: number; bad: number; off?: boolean; tone?: string }) {
  const cx = 60, cy = 62, r = 46, A = (v: number) => 200 - Math.max(0, Math.min(1, v)) * 220;
  const arc = (a: number, b: number, col: string) => <path d={sector(cx, cy, r - 5, r, A(b), A(a))} fill={col} />;
  return (
    <div className={"gauge" + (off ? " off" : "") + (value >= bad && !off ? " hot" : "")}>
      <svg viewBox="0 0 120 92">
        <circle cx={cx} cy={cy} r="55" fill="url(#tg-brass)" /><circle cx={cx} cy={cy} r="50" fill="url(#tg-face)" stroke="#2a1c0c" />
        {arc(0, warn, "rgba(63,143,92,.75)")}{arc(warn, bad, "#d99a1c")}{arc(bad, 1, "#c63a1a")}
        {Array.from({ length: 11 }, (_, i) => { const [x0, y0] = polar(cx, cy, r - 7, A(i / 10)), [x1, y1] = polar(cx, cy, r - (i % 5 ? 11 : 15), A(i / 10)); return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#33240f" strokeWidth={i % 5 ? 0.8 : 1.5} />; })}
        <text x={cx} y={cy - 12} textAnchor="middle" className="g-label">{label}</text>
        <g style={{ transform: `rotate(${90 - A(value)}deg)`, transformOrigin: `${cx}px ${cy}px` }} className="needle"><path d={`M${cx - 2},${cy + 10} L${cx},${cy - 38} L${cx + 2},${cy + 10} Z`} fill="#a8241a" /></g>
        <circle cx={cx} cy={cy} r="5" fill="#241a0e" />
        <rect x="26" y="74" width="68" height="17" rx="3" fill="#120d08" stroke="#8a6a3a" /><text x={cx} y="86.5" textAnchor="middle" className="g-read" fill={tone ?? "#ffd27a"}>{read}</text>
      </svg>
    </div>
  );
}

function Manual({ cl, oc }: { cl: ClusterInfo; oc: OcSettings }) {
  const c = useClient();
  const [f0, f1] = BALANCE.oc.manualFreq, [v0, v1] = BALANCE.oc.manualVolt;
  const set = (f: number, v: number) => c.cmd(c.game.setClusterProfile(cl.id, "manual", f, v));
  return (
    <div className="desk-manual">
      <label><span>{t("insp.freq")}</span><input className="slider" type="range" min={f0} max={f1} step={0.01} value={oc.freq} onChange={(e) => set(Number(e.target.value), oc.volt)} /><b>×{oc.freq.toFixed(2)}</b></label>
      <label><span>{t("insp.volt")}</span><input className="slider violet" type="range" min={v0} max={v1} step={0.01} value={oc.volt} onChange={(e) => set(oc.freq, Number(e.target.value))} /><b>×{oc.volt.toFixed(2)}</b></label>
      <p>{dynPower(oc) <= INCIDENTS.strain.freeDyn ? t("desk.manual_safe") : t("desk.manual_strain")}</p>
    </div>
  );
}

const LOSS_COLORS: Record<string, string> = { power: "#ff7a1a", thermal: "#ff4b3b", memory: "#b07cff", interconnect: "#3aa7c8", suitability: "#8a7b60", stability: "#ffb000", precision: "#e07ab8", research: "#7d5fd0" };

/** One bar: what the cluster could do, what arrives, and where the rest went. */
function LossBar({ cl }: { cl: ClusterInfo }) {
  const c = useClient();
  const task = c.game.activeTasks().find((x) => x.clusterId === cl.id && x.breakdown && x.status === "active");
  const b = task?.breakdown;
  const open = () => c.select({ kind: "cluster", id: cl.id });
  if (!b || b.theoretical <= 0) return <button className="lossbar idle" onClick={() => c.setWorkspace("operations")}><b>{t("desk.idle")}</b><span>{t("desk.idle_hint")}</span></button>;
  const total = Math.max(b.theoretical, b.useful);
  const shown = b.losses.filter((l) => l.lost > total * 0.004);
  return (
    <button className="lossbar" onClick={open} title={t("factor.explain")}>
      <span className="lb-head"><b>{fmtFlops(b.useful)}</b><i>{t("desk.of", { x: fmtFlops(b.theoretical) })}</i></span>
      <span className="lb-track"><i style={{ width: (b.useful / total) * 100 + "%", background: "linear-gradient(180deg,#a5eeff,#2fa6cc)" }} />{shown.map((l) => <i key={l.factor} style={{ width: (l.lost / total) * 100 + "%", background: `repeating-linear-gradient(-45deg, ${LOSS_COLORS[l.factor]} 0 4px, ${LOSS_COLORS[l.factor]}88 4px 8px)` }} />)}</span>
      <span className="lb-key">{shown.length ? shown.slice(0, 3).map((l) => <em key={l.factor}><u style={{ background: LOSS_COLORS[l.factor] }} />{t("factor." + l.factor)} −{fmtPct(l.lost / total)}</em>) : <em>{t("tel.no_bottleneck")}</em>}</span>
    </button>
  );
}

export function Desk() {
  const c = useClient();
  const s = c.state;
  const [pick, setPick] = useState<string | null>(null);
  const cls = s.facility.clusters.filter((x) => x.moduleIds.length > 1);
  const sel = c.ui.selection;
  const selected = sel?.kind === "cluster" ? sel.id : sel?.kind === "module" ? s.facility.runtime[sel.id]?.clusterId : null;
  const cl = cls.find((x) => x.id === selected) ?? cls.find((x) => x.id === pick) ?? cls.find((x) => x.valid) ?? cls[0];
  const oc = cl ? c.game.clusterProfile(cl.id) : null;
  const build = <button className="btn cyan desk-build" data-tut="enter-design" onClick={() => c.enterBuild()}><I.build size={20} /><span>{t("desk.design")}</span><kbd>B</kbd></button>;
  if (!cl || !oc) return <div className="cdesk nocluster"><p>{t("ops.no_clusters")}</p>{build}</div>;
  const locked = s.benchmarks.active?.clusterId === cl.id;
  const strain = s.strain[cl.id] ?? 0, open = incidentsUnlocked(c.game), rate = strainRate(c.game, cl);
  const left = rate > 0.02 ? (100 - strain) / rate : 0;
  const hot = cl.maxTempC;
  return (
    <div className="cdesk">
      <div className="desk-id">
        <div className="desk-tabs">{cls.map((x) => <button key={x.id} className={x.id === cl.id ? "on" : ""} style={{ ["--c" as string]: clusterColor(c, x.id) }} onClick={() => { setPick(x.id); c.select({ kind: "cluster", id: x.id }); }}>{x.label}</button>)}</div>
        <div className="desk-out">{cl.valid ? fmtFlops(cl.available) : "—"}</div>
        <div className="desk-sub">{locked ? t("reason.benchmark-active") : cl.valid ? t("desk.output") : t("issue." + (cl.issues[0] ?? "no-compute"))}</div>
        {c.game.hasFeature("burn-in") && (
          <button className={"gov" + (s.governor[cl.id] ? " on" : "")} title={t("desk.governor_hint")} disabled={locked} onClick={() => c.cmd(c.game.setGovernor(cl.id, !s.governor[cl.id]), "relay")}><i />{t("desk.governor")}</button>
        )}
      </div>
      <Telegraph active={oc.profile} locked={locked} onPick={(p) => c.cmd(c.game.setClusterProfile(cl.id, p, ocRatios(oc).freq, ocRatios(oc).volt), p === "boost" ? undefined : "relay")} />
      <div className="gauges">
        <div className="g-clock"><Gauge label={t("desk.clock")} value={(ocRatios(oc).freq - 0.6) / 0.85} read={"×" + ocRatios(oc).freq.toFixed(2)} warn={0.53} bad={0.72} /></div>
        <Gauge label={t("desk.heat")} value={(hot - 20) / 80} read={hot.toFixed(0) + "°C"} warn={0.625} bad={0.81} tone={hot >= 85 ? "#ff7a6a" : hot >= 70 ? "#ffb060" : undefined} />
        <Gauge label={t("desk.strain")} value={strain / 100} read={!open ? "—" : left > 0 ? "~" + Math.ceil(left) + " s" : strain > 1 ? Math.round(strain) + "%" : "OK"} warn={0.5} bad={0.8} off={!open} tone={strain > 80 ? "#ff7a6a" : undefined} />
      </div>
      <div className="desk-loss">{oc.profile === "manual" ? <Manual cl={cl} oc={oc} /> : <LossBar cl={cl} />}</div>
      {build}
    </div>
  );
}
