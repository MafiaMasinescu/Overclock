import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { t, getLang, modName, resName, taskName } from "../i18n";
import { WIKI_NUMBERS, wikiPages, wikiText } from "../i18n/wiki";
import { MODULE_MAP } from "../sim/content";
import { fmtBytes, fmtCash, fmtFlops, fmtNum, fmtW } from "../sim/format";
import { TAG_AXIS } from "../sim/sim";
import type { ModuleDef, TaskTag } from "../sim/types";
import { feedSpecs } from "./Console";
import { useClient, useThumbs } from "./hooks";
import { I } from "./icons";
import { Example } from "./Example";
import { Thumb } from "./widgets";

const GROUPS = ["guide", "module", "tag", "loss"] as const;
const kindOf = (p: string) => p.slice(0, p.indexOf(":"));
const idOf = (p: string) => p.slice(p.indexOf(":") + 1);

export function wikiTitle(p: string): string {
  const id = idOf(p);
  switch (kindOf(p)) {
    case "module": return modName(id);
    case "tag": return t("tag." + id);
    case "loss": return t("factor." + id);
    default: return t("wiki.p." + id);
  }
}

/** Turns [[page]] and [[page|label]] into links and fills in the numbers. */
function Rich({ text }: { text: string }) {
  const c = useClient();
  const out: ReactNode[] = [];
  text.replace(/\{(\w+)\}/g, (_, k: string) => { const v = WIKI_NUMBERS[k] ?? k; return typeof v === "number" ? fmtNum(v, v % 1 ? 1 : 0, getLang()) : v; }).split(/(\[\[[^\]]+\]\])/).forEach((s, i) => {
    if (!s.startsWith("[[")) { out.push(s); return; }
    const [page, label] = s.slice(2, -2).split("|");
    out.push(<button key={i} className="wlink" onClick={() => c.openWiki(page)}>{label ?? wikiTitle(page)}</button>);
  });
  return <p>{out}</p>;
}

const gain = (v: number) => "+" + Math.round((v - 1) * 100) + "%";
const AXES = ["serial", "parallel", "memory", "bandwidth", "latency"] as const;

/** What a tag does, which parts help, and who asks for it. All of it read from the game's own tables. */
export function TagFacts({ tag }: { tag: TaskTag }) {
  const c = useClient();
  const axis = TAG_AXIS[tag];
  const good = axis ? c.game.era.modules.filter((m) => m.suit[axis] > 1).sort((a, b) => b.suit[axis] - a.suit[axis]) : [];
  const jobs = c.game.era.tasks.filter((k) => k.phases.some((p) => p.tags.includes(tag)));
  const mine = axis ? c.state.facility.clusters.filter((x) => x.valid) : [];
  return (
    <>
      {(wikiText(getLang(), "tag:" + tag, c.game.era.id) ?? [t("tagd." + tag)]).map((p, i) => <Rich key={i} text={p} />)}
      {axis && (
        <div className="wbox">
          <h4>{t("wiki.best_parts")}</h4>
          {good.map((m) => <button key={m.id} className="wrow" onClick={() => c.openWiki("module:" + m.id)}><span>{modName(m.id)}</span><b className="ok">{gain(m.suit[axis])}</b></button>)}
          <small>{t("wiki.best_only")}{axis === "serial" && c.game.era.id === "tube" ? " " + t("wiki.serial_research", { r: resName("res-stored-program") }) : ""}</small>
          {mine.length > 0 && <small>{t("tags.matches", { list: mine.map((x) => `${x.label} ${gain(Math.max(1, x.suit[axis]))}`).join(" · ") })}</small>}
        </div>
      )}
      {jobs.length > 0 && <div className="wbox"><h4>{t("wiki.asked_by")}</h4><p>{jobs.map((k) => taskName(k.id)).join(" · ")}</p></div>}
    </>
  );
}

function ModulePage({ m }: { m: ModuleDef }) {
  const c = useClient();
  const thumbs = useThumbs();
  const lang = getLang();
  const good = AXES.filter((a) => m.suit[a] > 1);
  const TAG: Record<(typeof AXES)[number], TaskTag> = { serial: "serial", parallel: "parallel", memory: "memory-heavy", bandwidth: "bandwidth", latency: "latency" };
  const rows: [string, string][] = [[t("build.cost"), fmtCash(m.cost, lang)], [t("ws.size"), `${m.w}×${m.h}`]];
  if (m.computeFlops) rows.push([t("insp.compute"), fmtFlops(m.computeFlops)], [t("insp.precision"), t("tasks.digits", { n: m.precisionDigits })]);
  if (m.memoryBytes) rows.push([t("insp.memory"), fmtBytes(m.memoryBytes)], [t("insp.bandwidth"), fmtBytes(m.bandwidthBps) + "/s"]);
  rows.push(...feedSpecs(m));
  if (m.supplyW) rows.push([t("insp.supply"), fmtW(m.supplyW)]);
  if (m.loadW) rows.push([t("insp.power"), `${fmtW(m.idleW)} – ${fmtW(m.loadW)}`]);
  rows.push([t("insp.heat"), fmtW(m.heatW)]);
  if (m.overclockable) rows.push([t("wiki.stable_to"), `${m.stableFreq.toFixed(2)}×`]);
  if (m.category !== "power" && m.category !== "cooling") rows.push([t("wiki.trips_at"), `${m.thermal.shutdown}°C`]);
  if (m.unlock) rows.push([t("wiki.unlocked_by"), resName(m.unlock)]);
  return (
    <>
      <div className="wtoday"><div><span>{c.game.era.years[0]}</span><b>{modName(m.id)}</b></div><i>≈</i><div><span>{t("wiki.now")}</span><b>{t("today." + m.id)}</b></div></div>
      <Example page={"module:" + m.id} />
      <Rich text={t("todayd." + m.id)} />
      {(wikiText(lang, "module:" + m.id, c.game.era.id) ?? []).map((p, i) => <Rich key={i} text={p} />)}
      <div className="wcols">
        <div className="wbox"><h4>{t("wiki.spec")}</h4>{rows.map(([k, v]) => <div key={k} className="wrow"><span>{k}</span><b>{v}</b></div>)}</div>
        <div>
          <Thumb src={thumbs[m.id]} size={150} />
          {good.length > 0 && <div className="wbox"><h4>{t("wiki.good_at")}</h4>{good.map((a) => <button key={a} className="wrow" onClick={() => c.openWiki("tag:" + TAG[a])}><span>{t("tag." + TAG[a])}</span><b className="ok">{gain(m.suit[a])}</b></button>)}</div>}
        </div>
      </div>
    </>
  );
}

function TodayTable() {
  const c = useClient();
  const thumbs = useThumbs();
  return (
    <div className="wbox wtable">
      {c.game.era.modules.map((m) => (
        <button key={m.id} className="wrow" onClick={() => c.openWiki("module:" + m.id)}>
          <Thumb src={thumbs[m.id]} size={44} /><span>{modName(m.id)}</span><b>{t("today." + m.id)}</b><small>{t("todayd." + m.id)}</small>
        </button>
      ))}
    </div>
  );
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function Wiki() {
  const c = useClient();
  const lang = getLang();
  const era = c.game.era, pages = useMemo(() => wikiPages(era), [era]);
  const page = pages.includes(c.ui.wikiPage) ? c.ui.wikiPage : "guide:loop";
  const [q, setQ] = useState("");
  const main = useRef<HTMLDivElement>(null);
  const past = useRef<string[]>([]);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
    document.querySelector(".wentry.on")?.scrollIntoView({ block: "nearest" });
    if (past.current[past.current.length - 1] !== page) past.current.push(page);
  }, [page]);
  // old names, new names and page text are all searchable, so "GPU" finds the multiplier
  const index = useMemo(() => pages.map((p) => ({ p, title: fold(wikiTitle(p) + (kindOf(p) === "module" ? " " + t("today." + idOf(p)) : "")), text: fold((wikiText(lang, p, era.id) ?? []).join(" ") + (kindOf(p) === "module" ? " " + t("todayd." + idOf(p)) : "")) })), [lang, pages, era.id]);
  const words = fold(q).split(/\s+/).filter(Boolean);
  const hit = words.length ? index.filter((x) => words.every((w) => x.title.includes(w) || x.text.includes(w))).sort((a, b) => Number(words.every((w) => b.title.includes(w))) - Number(words.every((w) => a.title.includes(w)))).map((x) => x.p) : null;
  const entry = (p: string) => <button key={p} className={"wentry" + (p === page ? " on" : "")} onClick={() => c.openWiki(p)}><span>{wikiTitle(p)}</span>{kindOf(p) === "module" && <em>{t("today." + idOf(p))}</em>}</button>;
  const kind = kindOf(page), id = idOf(page);
  const back = () => { past.current.pop(); const p = past.current[past.current.length - 1]; if (p) c.openWiki(p); };
  return (
    <div className="workspace wiki">
      <nav className="windex">
        <label className="wsearch"><I.search /><input value={q} placeholder={t("wiki.search")} aria-label={t("wiki.search")} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && hit?.[0]) c.openWiki(hit[0]); if (e.key === "Escape") { setQ(""); e.currentTarget.blur(); } }} /></label>
        <div className="wlist">
          {hit ? (hit.length ? hit.map(entry) : <p className="wnone">{t("wiki.nothing")}</p>) : GROUPS.map((g) => (
            <section key={g}><h3>{t("wiki.g." + g)}</h3>{pages.filter((p) => kindOf(p) === g).map(entry)}</section>
          ))}
        </div>
      </nav>
      <article className="wpage" ref={main}>
        <div className="kick">{past.current.length > 1 && <button className="linkbtn" onClick={back}>← {t("common.back")}</button>}{t("wiki.g." + kind)}</div>
        <h1>{wikiTitle(page)}</h1>
        {kind !== "module" && <Example page={page} />}
        {kind === "module" ? <ModulePage m={MODULE_MAP[id]} /> : kind === "tag" ? <TagFacts tag={id as TaskTag} /> : (wikiText(lang, page, era.id) ?? []).map((p, i) => <Rich key={i} text={p} />)}
        {page === "guide:today" && <TodayTable />}
      </article>
    </div>
  );
}
