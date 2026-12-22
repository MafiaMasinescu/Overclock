import { useEffect, useRef, useState } from "react";
import { t, resName, modName, getLang } from "../i18n";
import type { GameClient } from "../app/client";
import { RESEARCH_MAP } from "../sim/content";
import { fmtCash, fmtDuration, fmtFlops, fmtPct } from "../sim/format";
import { useClient } from "./hooks";
import { I } from "./icons";
import { Bar } from "./widgets";

const CW = 238, RH = 129, PADX = 8, PADY = 6, NW = 206, NH = 104;

/** The project on show: the player's pick, else the running one, else the first that can be started. */
const shown = (c: GameClient) => c.ui.researchSel ?? c.state.research.active?.id ?? c.game.era.research.find((r) => c.game.researchStatus(r.id) === "available")?.id ?? c.game.era.research[0].id;

/** The tree alone. It has the whole page, because the selected project is explained in the dock. */
export function Research() {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const sel = shown(c);
  const a = s.research.active;
  const { research, tasks, years, capstone } = c.game.era;
  const TREE_W = PADX * 2 + Math.max(...research.map((r) => r.x)) * CW + NW, TREE_H = PADY * 2 + Math.max(...research.map((r) => r.y)) * RH + NH;
  const pos = (id: string) => ({ x: PADX + RESEARCH_MAP[id].x * CW, y: PADY + RESEARCH_MAP[id].y * RH });
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.max(0.55, Math.min(1.5, el.clientWidth / TREE_W, el.clientHeight / TREE_H))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [TREE_W, TREE_H]);
  return (
    <div className="workspace fill">
      <div className="ws-head">
        <div>
          <div className="kick">{t("rail.research")} · {years.join("–")}</div>
          <h1>{t("res.title")}</h1>
        </div>
        <div className="grow" />
        <div className="rd-total">
          <b>{Math.floor(s.research.rd)} RD</b>
          <div className="evid">
            {[...new Set(tasks.flatMap((d) => d.evidence))].map((e) => <span key={e} className={s.research.evidence.includes(e) ? "" : "no"}>{s.research.evidence.includes(e) ? "◆ " : "◇ "}{t("evidence." + e)}</span>)}
          </div>
        </div>
      </div>
      <div className="rmain" ref={box}>
        <div className="rtree" style={{ width: TREE_W, height: TREE_H, transform: `translateX(-50%) scale(${scale})` }}>
          <svg className="links">
            <defs>
              <linearGradient id="lg" x1="0" x2="1"><stop offset="0" stopColor="#6dff9c" /><stop offset="1" stopColor="#b07cff" /></linearGradient>
            </defs>
            {research.flatMap((r) => r.prereqs.map((p) => {
              const a0 = pos(p), b0 = pos(r.id);
              const x1 = a0.x + NW, y1 = a0.y + NH / 2, x2 = b0.x, y2 = b0.y + NH / 2;
              const done = s.research.status[p] === "completed";
              const mx = (x1 + x2) / 2;
              return <path key={p + r.id} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} fill="none" stroke={done ? "url(#lg)" : "#3a2f1f"} strokeWidth={done ? 2.2 : 1.5} strokeDasharray={done ? "" : "5 4"} />;
            }))}
          </svg>
          {research.map((r) => {
            const p = pos(r.id);
            const rs = c.game.researchStatus(r.id);
            const prog = a?.id === r.id ? a.progress / r.ops : rs === "completed" ? 1 : 0;
            return (
              <button key={r.id} className={"rnode " + rs + (sel === r.id ? " sel" : "") + (r.id === capstone ? " final" : "")} style={{ left: p.x, top: p.y, width: NW, height: NH }} aria-pressed={sel === r.id} onClick={() => { c.ui.researchSel = r.id; c.notify(); }} data-tut={"res-" + r.id}>
                <span className="dom">{t("res.domain." + r.domain)}</span>
                <span className="nm">{resName(r.id)}</span>
                <span className="mt"><span className="rd">{r.rd} RD</span><span>{fmtCash(r.cash, lang)}</span><span>{(r.ops / 1000).toFixed(0)}k ops</span></span>
                <span className={"flag " + (r.mandatory ? "m" : "o")}>{r.mandatory ? t("res.mandatory") : t("res.optional")}</span>
                {rs === "active" && <Bar value={prog} className="violet" />}
                {rs === "completed" && <span className="check"><I.check /></span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The selected project, in the dock while the Research page is open. */
export function ResearchCard() {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const [share, setShare] = useState(0.35);
  const sel = shown(c), d = RESEARCH_MAP[sel], st = c.game.researchStatus(sel), blockers = c.game.researchBlockers(sel), a = s.research.active;
  const need = (key: string, ok: boolean, text: string) => <li key={key} className={ok ? "ok" : "no"}>{ok ? <I.check /> : <I.x />} {text}</li>;
  return (
    <section className="drawer open rcard" style={{ ["--p" as string]: "var(--violet)" }} data-tut="research-card">
      <div className="drawer-h"><div className="drawer-t"><i className="tick" /><b>{resName(d.id)}</b><span className="grow" /><span className={"rstate " + st}>{t("res." + st)}</span></div></div>
      <div className="drawer-b insp">
        <div className="desc">{t("rsd." + d.id)}</div>
        <div className="kv">
          <span className="k">{t("res.cost")}</span><span className="v"><span style={{ color: "var(--violet)" }}>{d.rd} RD</span> · {fmtCash(d.cash, lang)}</span>
          <span className="k">{t("res.work")}</span><span className="v">{(d.ops / 1000).toFixed(0)}k ops</span>
          <span className="k">{t("res.unlocks")}</span><span className="v" style={{ color: "var(--amber-soft)" }}>{[...d.unlocksModules.map(modName), ...(d.feature ? [t("feature." + d.feature)] : []), ...(d.id === c.game.era.capstone ? ["★ " + t("rev.title")] : [])].join(", ") || "—"}</span>
        </div>
        {st !== "completed" && d.prereqs.length + d.evidence.length + d.benchmarks.length > 0 && (
          <div>
            <div className="rneed">{t("res.requires")}</div>
            <ul className="blk">
              {d.prereqs.map((p) => need(p, s.research.status[p] === "completed", resName(p)))}
              {d.evidence.map((e) => need(e, s.research.evidence.includes(e), t("res.blocker.evidence", { x: t("evidence." + e) })))}
              {d.benchmarks.map((b) => need(b, !!s.benchmarks.best[b]?.passed, t("res.blocker.benchmark", { x: t("bench." + b) })))}
            </ul>
          </div>
        )}
        {st === "active" && a ? (
          <>
            <Bar value={a.progress / d.ops} className="violet" />
            <div className="desc">{t("res.progress", { p: Math.floor((a.progress / d.ops) * 100), f: fmtFlops(s.research.delivered), t: s.research.delivered > 0 ? fmtDuration((d.ops - a.progress) / s.research.delivered) : "—" })}</div>
            <div className="manual"><span>{t("res.reserve")}</span><input className="slider violet" type="range" min={d.minShare} max={1} step={0.05} value={a.share} onChange={(e) => c.cmd(c.game.setResearchShare(Number(e.target.value)))} /><b>{fmtPct(a.share)}</b></div>
            <button className="btn sm danger" onClick={() => c.cmd(c.game.cancelResearch(), "remove")}>{t("res.cancel")}</button>
          </>
        ) : st !== "completed" && (
          <>
            <div className="manual" title={t("res.reserve_hint", { m: fmtPct(d.minShare) })}><span>{t("res.reserve")}</span><input className="slider violet" type="range" min={d.minShare} max={1} step={0.05} value={Math.max(share, d.minShare)} onChange={(e) => setShare(Number(e.target.value))} /><b>{fmtPct(Math.max(share, d.minShare))}</b></div>
            {blockers.filter((b) => b === "rd" || b === "cash").map((b) => <div key={b} className="alert bad"><I.warn /> {t("reason." + b)}</div>)}
            {a && <div className="alert"><I.warn /> {t("reason.research-busy")}</div>}
            <button className="btn violet" data-tut="research-start" disabled={st !== "available" || blockers.length > 0 || !!a} onClick={() => { if (c.cmd(c.game.startResearch(sel, share))) c.ui.researchSel = null; }}>{t("res.start")}</button>
          </>
        )}
      </div>
    </section>
  );
}
