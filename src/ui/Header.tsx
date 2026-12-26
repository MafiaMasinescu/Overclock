import { useEffect, useRef } from "react";
import { t, getLang } from "../i18n";
import { eventParams, type GameClient } from "../app/client";
import { ERAS } from "../sim/content";
import { fmtCash, fmtFlops, fmtPct, fmtW, gameDate } from "../sim/format";
import type { LogEntry } from "../sim/types";
import { I } from "./icons";
import { useClient } from "./hooks";
import { useTween } from "./widgets";

/** The next big thing of the second era. */
function solidGoal(c: GameClient): string {
  const s = c.state, has = (id: string) => s.research.status[id] === "completed";
  if (s.campaign.revealed) return "done";
  if (!s.facility.clusters.some((x) => x.store)) return "drum";
  if (!s.tasks.completedDefs.includes("job-bakery")) return "bakery";
  if (!has("sol-point-contact")) return "point";
  if (!has("sol-junction")) return "junction";
  if (!has("sol-silicon")) return "silicon";
  if (!["bench-solid", "bench-suite"].every((b) => s.benchmarks.best[b]?.passed)) return "tests";
  return s.research.evidence.includes("orbit-data") ? "final" : "orbit";
}

export function objectiveKey(c: GameClient): string {
  const s = c.state;
  if (s.campaign.era === "transistor") return "obj.s_" + solidGoal(c);
  if (s.campaign.revealed) return "obj.done";
  const pro = s.prologue.phase;
  if (pro !== "done") return pro === "room" ? "obj.prologue" : pro === "offer" ? "obj.offer" : "obj.panel";
  if (!s.facility.clusters.some((x) => x.valid) && !s.tasks.completedDefs.length) return "obj.build";
  if (!s.tasks.completedDefs.includes("task-weather-pilot")) return "obj.first_task";
  const st = s.research.status;
  if (st["res-stored-program"] !== "completed" || st["res-benchmark-method"] !== "completed") return "obj.research";
  if (!s.benchmarks.best["bench-peak"]?.passed || !s.benchmarks.best["bench-sustained"]?.passed) return "obj.benchmarks";
  if (!s.research.evidence.includes("monte-carlo")) return "obj.evidence";
  return "obj.final";
}

/** The latest event, always in view. Opens downwards as a see-through sheet over the hall. */
function EventLog() {
  const c = useClient();
  const s = c.state;
  const box = useRef<HTMLDivElement>(null);
  const open = c.ui.logOpen;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) { c.ui.logOpen = false; c.notify(); } };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open, c]);
  const line = (e: LogEntry) => {
    const sec = Math.floor(e.tick / 10), text = t("ev." + e.kind, eventParams(e.params));
    return <span key={e.id} className={"e " + e.severity} title={text}><i>{String(Math.floor(sec / 60)).padStart(2, "0")}:{String(sec % 60).padStart(2, "0")}</i>{text}</span>;
  };
  const latest = s.log[s.log.length - 1];
  return (
    <div className={"hlog" + (open ? " open" : "")} ref={box}>
      <button className="hlog-h" aria-expanded={open} title={t("log.title")} onClick={() => { c.ui.logOpen = !open; c.notify(); }}>
        <I.log />{latest ? line(latest) : <span className="e">{t("log.empty")}</span>}<span className="chev">{open ? "▴" : "▾"}</span>
      </button>
      {open && <div className="hlog-list">{s.log.slice(-60).reverse().map(line)}</div>}
    </div>
  );
}

export function Header() {
  const c = useClient();
  const s = c.state, f = s.facility;
  const lang = getLang();
  const date = gameDate(s, lang);
  const cash = useTween(s.economy.cash);
  const useful = useTween(f.usefulTotal);
  let maxT = f.roomTempC;
  for (const r of Object.values(f.runtime)) maxT = Math.max(maxT, r.tempC);
  const tcls = maxT >= 85 ? "crit" : maxT >= 70 ? "warn" : "";
  const perMin = c.game.steadyPerMin();
  const powerPct = f.supplyW > 0 ? f.deliveredW / f.supplyW : 0;
  const [from, to] = [ERAS[s.campaign.era].from, ERAS[s.campaign.era].to];
  const tColor = maxT >= 85 ? "#ff3b3b" : maxT >= 70 ? "#ff7a1a" : "#ffd27a";
  return (
    <header className="header">
      <div className="logo">
        <div className="word">OVER<span>CLOCK</span></div>
        <div className="co" title={s.companyName}>{s.companyName}</div>
      </div>
      <div className="era">
        <div className="row">
          <span className="year">{date.year}</span>
          <span className="eraname">{t(s.prologue.phase !== "done" ? "pro.era" : s.campaign.era === "transistor" ? (s.campaign.revealed ? "hdr.era_chip" : "hdr.era_transistor") : s.campaign.revealed ? "hdr.era_solid" : "hdr.era_tube")}</span>
          <span className="date">{date.label}</span>
        </div>
        <div className="yearbar" title={`${from} → ${to - 1}`}>
          <i style={{ width: date.done * 100 + "%" }} />
          {Array.from({ length: to - from - 1 }, (_, i) => <b key={i} style={{ left: ((i + 1) / (to - from)) * 100 + "%" }} />)}
        </div>
        <div className="objective" data-tut="objective" title={t("hdr.objective")}><em>▸</em>{t(objectiveKey(c))}</div>
      </div>
      {c.has("time") && (
        <div className="timectl" data-tut="time">
          <button className={"tbtn pause" + (c.paused || c.hold ? " on" : "")} title={t("time.pause")} onClick={() => c.setPaused(!c.paused)}><I.pause size={16} /></button>
          {[1, 2, 4].map((sp, i) => (
            <button key={sp} className={"tbtn" + (!c.paused && !c.hold && c.speed === sp ? " on" : "")} title={t("time.speed", { x: sp, k: i + 1 })} onClick={() => c.setSpeed(sp)}>{sp}×</button>
          ))}
        </div>
      )}
      {c.has("log") ? <EventLog /> : <div className="hlog" />}
      <div className="resources">
        <div className={"res cash" + (s.economy.cash < 0 ? " neg" : "")} title={t("hdr.cash_hint")}>
          <div className="lbl">{t("hdr.cash")}</div>
          <div className="val">{fmtCash(cash, lang)}</div>
          {c.has("output") && <div className="sub">{(perMin >= 0 ? "+" : "") + fmtCash(perMin, lang)}{t("common.per_min")}</div>}
        </div>
        {c.has("output") && (
          <>
            <div className="res compute" title={t("hdr.compute_hint")}>
              <div className="lbl">{t("hdr.compute")}</div>
              <div className="val">{fmtFlops(useful)}</div>
              <div className="sub">{f.theoreticalTotal > 0 && f.usefulTotal > f.theoreticalTotal * 1.005 ? t("desk.bonus_short", { p: fmtPct(f.usefulTotal / f.theoreticalTotal - 1) }) : t("desk.of_short", { x: fmtFlops(f.theoreticalTotal) })}</div>
              <div className="mini"><i style={{ width: (f.theoreticalTotal > 0 ? Math.min(1, f.usefulTotal / f.theoreticalTotal) : 0) * 100 + "%", background: "var(--cyan)" }} /></div>
            </div>
            <div className="res power">
              <div className="lbl">{t("hdr.power")}</div>
              <div className="val">{fmtW(f.deliveredW)}</div>
              <div className="sub">{t("desk.of_short", { x: fmtW(f.supplyW) })}</div>
              <div className="mini"><i style={{ width: Math.min(1, powerPct) * 100 + "%", background: powerPct > 0.92 ? "var(--red)" : "var(--orange)" }} /></div>
            </div>
          </>
        )}
        {c.has("heat") && (
          <div className={"res temp " + tcls} data-tut="header-temp">
            <div className="lbl">{t("hdr.temp")}</div>
            <div className="val">{maxT.toFixed(1)}°C</div>
            <div className="sub">{t("tel.room")} {f.roomTempC.toFixed(0)}°C</div>
            <div className="mini"><i style={{ width: Math.min(1, Math.max(0, (maxT - 20) / 75)) * 100 + "%", background: tColor }} /></div>
          </div>
        )}
        {c.has("research") && (
          <div className="res chips">
            <span className="chip" title={t("hdr.rd")}>RD <b>{Math.floor(s.research.rd)}</b></span>
            <span className="chip rep" title={t("hdr.rep")}>REP <b>{s.campaign.reputation.toFixed(1)}</b></span>
          </div>
        )}
        <button className="hdr-icon" title={t("settings.fullscreen")} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); }}><I.fullscreen /></button>
      </div>
    </header>
  );
}
