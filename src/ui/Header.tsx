import { t, getLang } from "../i18n";
import type { GameClient } from "../app/client";
import { fmtCash, fmtFlops, fmtW, gameDate } from "../sim/format";
import { I } from "./icons";
import { useClient } from "./hooks";
import { useTween } from "./widgets";

export function objectiveKey(c: GameClient): string {
  const s = c.state;
  if (s.campaign.revealed) return "obj.done";
  if (s.prologue.phase !== "done") return "obj.prologue";
  if (!s.facility.clusters.some((x) => x.valid) && !s.tasks.completedDefs.length) return "obj.build";
  if (!s.tasks.completedDefs.includes("task-weather-pilot")) return "obj.first_task";
  const st = s.research.status;
  if (st["res-stored-program"] !== "completed" || st["res-benchmark-method"] !== "completed") return "obj.research";
  if (!s.benchmarks.best["bench-peak"]?.passed || !s.benchmarks.best["bench-sustained"]?.passed) return "obj.benchmarks";
  if (!s.research.evidence.includes("monte-carlo")) return "obj.evidence";
  return "obj.final";
}

export function Header() {
  const c = useClient();
  const s = c.state, f = s.facility;
  const lang = getLang();
  const date = gameDate(s.tick, lang);
  const cash = useTween(s.economy.cash);
  const useful = useTween(f.usefulTotal);
  let maxT = f.roomTempC;
  let hot: string | null = null;
  for (const [id, r] of Object.entries(f.runtime)) if (r.tempC > maxT) { maxT = r.tempC; hot = id; }
  const hotDef = hot ? f.live.modules[hot]?.defId : null;
  const tcls = maxT >= 85 ? "crit" : maxT >= 70 ? "warn" : "";
  const powerPct = f.supplyW > 0 ? f.deliveredW / f.supplyW : 0;
  const yearFrac = s.prologue.phase !== "done" ? 0 : Math.min(1, s.tick / (1200 * 10 * 3));
  const tColor = maxT >= 85 ? "#ff3b3b" : maxT >= 70 ? "#ff7a1a" : "#ffd27a";
  void hotDef;
  return (
    <header className="header">
      <div className="logo">
        <div className="word">OVER<span>CLOCK</span></div>
        <div className="co">{s.companyName}</div>
      </div>
      <div className="era">
        <div className="row">
          <span className="year">{date.year}</span>
          <span className="eraname">{t(s.campaign.revealed ? "hdr.era_solid" : "hdr.era_tube")}</span>
          <span className="date">{date.label}</span>
        </div>
        <div className="yearbar" title="1946 → 1948">
          <i style={{ width: yearFrac * 100 + "%" }} />
          <b style={{ left: "33.3%" }} /><b style={{ left: "66.6%" }} />
        </div>
        <div className="objective" data-tut="objective"><em>{t("hdr.objective").toUpperCase()}</em>{t(objectiveKey(c))}</div>
      </div>
      <div className="timectl" data-tut="time">
        <button className={"tbtn pause" + (c.paused ? " on" : "")} title={t("time.pause")} onClick={() => c.setPaused(!c.paused)}><I.pause size={16} /></button>
        {[1, 2, 4].map((sp, i) => (
          <button key={sp} className={"tbtn" + (!c.paused && c.speed === sp ? " on" : "")} title={t("time.speed", { x: sp, k: i + 1 })} onClick={() => c.setSpeed(sp)}>{sp}×</button>
        ))}
      </div>
      <div className="resources">
        <div className={"res cash" + (s.economy.cash < 0 ? " neg" : "")}>
          <div className="ic"><I.cash size={22} /></div>
          <div>
            <div className="lbl">{t("hdr.cash")}</div>
            <div className="val">{fmtCash(cash, lang)}</div>
            <div className="sub">{(s.economy.incomePerMin >= 0 ? "+" : "") + fmtCash(s.economy.incomePerMin, lang)}{t("common.per_min")}</div>
          </div>
        </div>
        <div className="res compute">
          <div className="ic"><I.compute size={22} /></div>
          <div>
            <div className="lbl">{t("hdr.compute")}</div>
            <div className="val">{fmtFlops(useful)}</div>
            <div className="sub">{fmtFlops(f.theoreticalTotal)} {t("hdr.theoretical")}</div>
          </div>
          <div className="mini"><i style={{ width: (f.theoreticalTotal > 0 ? Math.min(1, f.usefulTotal / f.theoreticalTotal) : 0) * 100 + "%", background: "var(--cyan)" }} /></div>
        </div>
        <div className="res power">
          <div className="ic"><I.power size={22} /></div>
          <div>
            <div className="lbl">{t("hdr.power")}</div>
            <div className="val">{fmtW(f.deliveredW)}</div>
            <div className="sub">/ {fmtW(f.supplyW)}</div>
          </div>
          <div className="mini"><i style={{ width: Math.min(1, powerPct) * 100 + "%", background: powerPct > 0.92 ? "var(--red)" : "var(--orange)" }} /></div>
        </div>
        <div className={"res temp " + tcls} data-tut="header-temp">
          <div className="ic"><I.temp size={22} color={tColor} /></div>
          <div>
            <div className="lbl">{t("hdr.temp")}</div>
            <div className="val">{maxT.toFixed(1)}°C</div>
            <div className="sub">{t("tel.room")} {f.roomTempC.toFixed(1)}°C</div>
          </div>
          <div className="mini"><i style={{ width: Math.min(1, Math.max(0, (maxT - 20) / 75)) * 100 + "%", background: tColor }} /></div>
        </div>
        <div className="res chips">
          <span className="chip" title={t("hdr.rd")}>RD <b>{Math.floor(s.research.rd)}</b></span>
          <span className="chip rep" title={t("hdr.rep")}>REP <b>{s.campaign.reputation.toFixed(1)}</b></span>
        </div>
        <button className="hdr-icon" title={t("settings.fullscreen")} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); }}><I.fullscreen /></button>
      </div>
    </header>
  );
}
