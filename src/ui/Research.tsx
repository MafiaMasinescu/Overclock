import { useEffect, useRef, useState } from "react";
import { t, resName, modName, getLang } from "../i18n";
import { RESEARCH, RESEARCH_MAP } from "../sim/content";
import { fmtCash, fmtDuration, fmtFlops, fmtPct } from "../sim/format";
import { useClient } from "./hooks";
import { I } from "./icons";
import { Bar } from "./widgets";

const CW = 238, RH = 124, PADX = 8, PADY = 10, NW = 206, NH = 94;

export function Research() {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const [sel, setSel] = useState<string>(s.research.active?.id ?? RESEARCH.find((r) => c.game.researchStatus(r.id) === "available")?.id ?? RESEARCH[0].id);
  const [share, setShare] = useState(0.35);
  const d = RESEARCH_MAP[sel];
  const st = c.game.researchStatus(sel);
  const blockers = c.game.researchBlockers(sel);
  const a = s.research.active;
  const pos = (id: string) => ({ x: PADX + RESEARCH_MAP[id].x * CW, y: PADY + RESEARCH_MAP[id].y * RH });
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const maxX = Math.max(...RESEARCH.map((r) => r.x)), maxY = Math.max(...RESEARCH.map((r) => r.y));
  const treeW = PADX * 2 + maxX * CW + NW, treeH = PADY * 2 + maxY * RH + NH;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.max(0.6, Math.min(1.25, el.clientWidth / treeW))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [treeW]);
  return (
    <div className="workspace">
      <div className="ws-head">
        <div>
          <div className="kick">{t("rail.research")} · 1946–1948</div>
          <h1>{t("res.title")}</h1>
        </div>
        <div className="grow" />
        <div style={{ textAlign: "right" }}>
          <div style={{ fontFamily: "var(--display)", fontSize: 22, color: "var(--violet)", textShadow: "0 0 12px rgba(176,124,255,0.5)" }}>{Math.floor(s.research.rd)} RD</div>
          <div className="evid" style={{ marginTop: 4 }}>
            {["wiring-data", "monte-carlo", "matrix-methods"].map((e) => <span key={e} className={s.research.evidence.includes(e) ? "" : "no"}>{s.research.evidence.includes(e) ? "◆ " : "◇ "}{t("evidence." + e)}</span>)}
          </div>
        </div>
      </div>
      <div className="rlayout">
        <div className="rmain" ref={box} style={{ height: treeH * scale }}>
          <div className="rtree" style={{ width: treeW, height: treeH, transform: `scale(${scale})` }}>
            <svg className="links">
              <defs>
                <linearGradient id="lg" x1="0" x2="1"><stop offset="0" stopColor="#6dff9c" /><stop offset="1" stopColor="#b07cff" /></linearGradient>
              </defs>
              {RESEARCH.flatMap((r) => r.prereqs.map((p) => {
                const a0 = pos(p), b0 = pos(r.id);
                const x1 = a0.x + NW, y1 = a0.y + NH / 2, x2 = b0.x, y2 = b0.y + NH / 2;
                const done = s.research.status[p] === "completed";
                const mx = (x1 + x2) / 2;
                return <path key={p + r.id} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} fill="none" stroke={done ? "url(#lg)" : "#3a2f1f"} strokeWidth={done ? 2.2 : 1.5} strokeDasharray={done ? "" : "5 4"} />;
              }))}
            </svg>
            {RESEARCH.map((r) => {
              const p = pos(r.id);
              const rs = c.game.researchStatus(r.id);
              const prog = a?.id === r.id ? a.progress / r.ops : rs === "completed" ? 1 : 0;
              return (
                <div key={r.id} className={"rnode " + rs + (sel === r.id ? " sel" : "") + (r.id === "res-transistor-theory" ? " final" : "")} style={{ left: p.x, top: p.y, width: NW, height: NH }} onClick={() => setSel(r.id)} data-tut={"res-" + r.id}>
                  <span className={"flag " + (r.mandatory ? "m" : "o")}>{r.mandatory ? t("res.mandatory") : t("res.optional")}</span>
                  <div className="dom">{t("res.domain." + r.domain)}</div>
                  <div className="nm">{resName(r.id)}</div>
                  <div className="mt"><span className="rd">{r.rd} RD</span><span>{fmtCash(r.cash, lang)}</span><span>{(r.ops / 1000).toFixed(0)}k ops</span></div>
                  {rs === "active" && <Bar value={prog} className="violet" />}
                  {rs === "completed" && <span className="check"><I.check /></span>}
                </div>
              );
            })}
          </div>
        </div>
        <div className="panel rdetail">
          <div className="panel-title"><span className="tick" style={{ background: "var(--violet)" }} />{t("res." + (st === "active" ? "active" : st))}</div>
          <div className="insp">
            <div className="dom" style={{ fontFamily: "var(--display)", fontSize: 9.5, letterSpacing: "0.2em", color: "var(--faint)" }}>{t("res.domain." + d.domain).toUpperCase()}</div>
            <div className="nm" style={{ fontFamily: "var(--display)", fontSize: 19, fontWeight: 700 }}>{resName(d.id)}</div>
            <div className="desc">{t("rsd." + d.id)}</div>
            <div className="kv">
              <span className="k">{t("res.cost")}</span><span className="v"><span style={{ color: "var(--violet)" }}>{d.rd} RD</span> · {fmtCash(d.cash, lang)}</span>
              <span className="k">{t("res.work")}</span><span className="v">{(d.ops / 1000).toFixed(0)}k ops</span>
              <span className="k">{t("res.unlocks")}</span><span className="v" style={{ color: "var(--amber-soft)" }}>{[...d.unlocksModules.map(modName), ...(d.feature ? [t("feature." + d.feature)] : []), ...(d.id === "res-transistor-theory" ? ["★ " + t("rev.title")] : [])].join(", ") || "—"}</span>
            </div>
            {(d.prereqs.length > 0 || d.evidence.length > 0 || d.benchmarks.length > 0) && (
              <div>
                <div style={{ fontSize: 10, letterSpacing: "0.15em", color: "var(--faint)", fontFamily: "var(--display)" }}>{t("res.requires").toUpperCase()}</div>
                <ul className="blk">
                  {d.prereqs.map((p) => <li key={p} className={s.research.status[p] === "completed" ? "ok" : "no"}>{s.research.status[p] === "completed" ? <I.check /> : <I.x />} {resName(p)}</li>)}
                  {d.evidence.map((e) => <li key={e} className={s.research.evidence.includes(e) ? "ok" : "no"}>{s.research.evidence.includes(e) ? <I.check /> : <I.x />} {t("res.blocker.evidence", { x: t("evidence." + e) })}</li>)}
                  {d.benchmarks.map((b) => <li key={b} className={s.benchmarks.best[b]?.passed ? "ok" : "no"}>{s.benchmarks.best[b]?.passed ? <I.check /> : <I.x />} {t("res.blocker.benchmark", { x: t("bench." + b) })}</li>)}
                </ul>
              </div>
            )}
            {st === "active" && a ? (
              <>
                <Bar value={a.progress / d.ops} className="violet" />
                <div style={{ fontSize: 11, color: "var(--dim)" }}>{t("res.progress", { p: Math.floor((a.progress / d.ops) * 100), f: fmtFlops(s.research.delivered), t: s.research.delivered > 0 ? fmtDuration((d.ops - a.progress) / s.research.delivered) : "—" })}</div>
                <div className="manual"><span>{t("res.reserve")}</span><input className="slider violet" type="range" min={d.minShare} max={1} step={0.05} value={a.share} onChange={(e) => c.cmd(c.game.setResearchShare(Number(e.target.value)))} /><b>{fmtPct(a.share)}</b></div>
                <div style={{ fontSize: 10, color: "var(--faint)" }}>{t("res.reserve_hint", { m: fmtPct(d.minShare) })}</div>
                <button className="btn sm danger" onClick={() => c.cmd(c.game.cancelResearch(), "remove")}>{t("res.cancel")}</button>
              </>
            ) : st === "completed" ? (
              <div className="alert ok"><I.check /> {t("res.completed")}</div>
            ) : (
              <>
                <div className="manual"><span>{t("res.reserve")}</span><input className="slider violet" type="range" min={d.minShare} max={1} step={0.05} value={Math.max(share, d.minShare)} onChange={(e) => setShare(Number(e.target.value))} /><b>{fmtPct(Math.max(share, d.minShare))}</b></div>
                <div style={{ fontSize: 10, color: "var(--faint)" }}>{t("res.reserve_hint", { m: fmtPct(d.minShare) })}</div>
                {blockers.filter((b) => b === "rd" || b === "cash").map((b) => <div key={b} className="alert bad"><I.warn /> {t("reason." + b)}</div>)}
                {a && <div className="alert"><I.warn /> {t("reason.research-busy")}</div>}
                <button className="btn violet" data-tut="research-start" disabled={st !== "available" || blockers.length > 0 || !!a} onClick={() => c.cmd(c.game.startResearch(sel, share))}>{t("res.start")}</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
