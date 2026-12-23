import { useState } from "react";
import { t } from "../i18n";
import { BALANCE } from "../sim/content";
import { fmtFlops } from "../sim/format";
import { INCIDENTS, incidentsUnlocked, strainRate } from "../sim/incidents";
import { dynPower, ocRatios } from "../sim/sim";
import { isGuarded } from "../sim/tutorial";
import type { ClusterInfo, OcProfile, OcSettings } from "../sim/types";
import { clusterColor, clusterIssues, Panel } from "./Panels";
import { Analyzer, Sockets } from "./Analyzer";
import { Dispatch, Zones } from "./Dispatch";
import { Cold, Scope } from "./Scope";
import { Islands, Timeline } from "./Timeline";
import { Channels, Console } from "./Console";
import { useClient } from "./hooks";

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
      <svg viewBox="4 6 112 112">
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
      {c.game.era.signature === "strain" && <p>{dynPower(oc) <= INCIDENTS.strain.freeDyn ? t("desk.manual_safe") : t("desk.manual_strain")}</p>}
    </div>
  );
}

/** The machine's controls: which cluster, how hard it runs, and what that costs in heat and strain. */
export function ControlPanel() {
  const c = useClient();
  const s = c.state;
  const [pick, setPick] = useState<string | null>(null);
  const cls = s.facility.clusters.filter((x) => x.moduleIds.length > 1);
  const sel = c.ui.selection;
  const selected = sel?.kind === "cluster" ? sel.id : sel?.kind === "module" ? s.facility.runtime[sel.id]?.clusterId : null;
  // while the clock stands still for Boost, only the contract's own cluster can restart it
  const held = c.hold === "boost" || c.hold === "reboost" ? c.game.activeTasks().find((x) => isGuarded(c.game, x))?.clusterId : null;
  const cl = cls.find((x) => x.id === held) ?? cls.find((x) => x.id === pick) ?? cls.find((x) => x.id === selected) ?? cls.find((x) => x.valid) ?? cls[0];
  const oc = cl ? c.game.clusterProfile(cl.id) : null;
  if (!cl || !oc) return <Panel id="control" title={t("ctl.title")} color="var(--amber)" summary={t("ctl.none")}><div className="insp"><div className="desc">{t("ops.no_clusters")}</div></div></Panel>;
  const locked = s.benchmarks.active?.clusterId === cl.id;
  const strain = s.strain[cl.id] ?? 0, open = incidentsUnlocked(c.game), rate = strainRate(c.game, cl);
  const left = rate > 0.02 ? (100 - strain) / rate : 0;
  const hot = cl.maxTempC, lim = c.game.era.heat, feed = c.game.era.signature === "feed", cache = c.game.era.signature === "cache", wait = s.feed.clusters[cl.id]?.waiting ?? 0;
  const setProfile = (p: OcProfile) => c.cmd(c.game.setClusterProfile(cl.id, p, ocRatios(oc).freq, ocRatios(oc).volt), p === "boost" ? undefined : "relay");
  const summary = `${t("insp.oc." + oc.profile)} · ${hot.toFixed(0)}°C${strain > 1 ? ` · ${t("ctl.strain", { p: Math.round(strain) })}` : ""}${feed ? ` · ${t("feed.wait").toLowerCase()} ${Math.round(wait * 100)}%` : ""}${cache ? ` · ${t("cache.wait").toLowerCase()} ${Math.round((s.cache[cl.id]?.wait ?? 0) * 100)}%` : ""}`;
  return (
    <Panel id="control" title={t("ctl.title")} color="var(--amber)" summary={summary} tone={strain > 80 || hot >= lim.critical || wait > 0.4 ? "#ff8a80" : undefined}>
      <div className="ctl">
        <div className="ctl-id">
          {cls.length > 1 && <div className="ctl-tabs">{cls.map((x) => <button key={x.id} className={x.id === cl.id ? "on" : ""} style={{ ["--c" as string]: clusterColor(c, x.id) }} title={t("insp.cluster", { x: x.label })} onClick={() => setPick(x.id)}>{x.label}</button>)}</div>}
          <div className="ctl-out">{cl.valid ? fmtFlops(cl.available) : "—"}</div>
          <div className="ctl-sub">{locked ? t("reason.benchmark-active") : cl.valid ? t("ctl.clock", { x: ocRatios(oc).freq.toFixed(2) }) : clusterIssues(c, cl)[0] ?? ""}</div>
        </div>
        {c.game.era.signature === "traffic" ? <><Dispatch cl={cl} active={oc.profile} locked={locked} onPick={setProfile} /><Zones cl={cl} /></> : c.game.era.signature === "sync" ? <><Timeline cl={cl} active={oc.profile} locked={locked} onPick={setProfile} /><Islands cl={cl} /></> : c.game.era.signature === "coherence" ? <><Scope cl={cl} active={oc.profile} locked={locked} onPick={setProfile} /><Cold cl={cl} /></> : cache ? <><Analyzer cl={cl} active={oc.profile} locked={locked} onPick={setProfile} /><Sockets cl={cl} /></> : feed ? <><Console cl={cl} active={oc.profile} locked={locked} onPick={setProfile} /><Channels cl={cl} /></> : <Telegraph active={oc.profile} locked={locked} onPick={setProfile} />}
        {c.game.era.signature === "strain" && <div className="gauges">
          <Gauge label={t("desk.heat")} value={(hot - 20) / 80} read={hot.toFixed(0) + "°C"} warn={0.625} bad={0.81} tone={hot >= 85 ? "#ff7a6a" : hot >= 70 ? "#ffb060" : undefined} />
          <Gauge label={t("desk.strain")} value={strain / 100} read={!open ? "—" : left > 0 ? "~" + Math.ceil(left) + " s" : strain > 1 ? Math.round(strain) + "%" : "OK"} warn={0.5} bad={0.8} off={!open} tone={strain > 80 ? "#ff7a6a" : undefined} />
        </div>}
        {oc.profile === "manual" && <Manual cl={cl} oc={oc} />}
        {c.game.era.signature === "strain" && c.game.hasFeature("burn-in") && (
          <button className={"gov" + (s.governor[cl.id] ? " on" : "")} title={t("desk.governor_hint")} disabled={locked} onClick={() => c.cmd(c.game.setGovernor(cl.id, !s.governor[cl.id]), "relay")}><i />{t("desk.governor")}</button>
        )}
      </div>
    </Panel>
  );
}
