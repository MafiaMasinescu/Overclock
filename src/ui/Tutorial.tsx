import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getLang, resName, t, taskName } from "../i18n";
import { RESEARCH_MAP, TASK_MAP } from "../sim/content";
import { fmtCash } from "../sim/format";
import { guide, stepsOf } from "../sim/tutorial";
import type { GridView } from "../render/GridView";
import { useClient, ViewCtx } from "./hooks";
import { audio } from "../audio/audio";

interface MemoProps { text: string; note?: string; title?: string; side?: ReactNode; progress?: number; closed?: boolean; hold?: boolean }

/** A typed note from Dr. Kessler, pinned to the top of the dock. */
export function MemoCard({ text, note = "", title = "Memo", side, progress = 0, closed = false, hold = false }: MemoProps) {
  const [chars, setChars] = useState(0);
  useEffect(() => { setChars(0); }, [text]);
  useEffect(() => {
    if (chars >= text.length) return;
    const id = setTimeout(() => { setChars((n) => Math.min(text.length, n + 2)); if (chars % 6 === 0) audio.play("typewriter"); }, 16);
    return () => clearTimeout(id);
  }, [chars, text]);
  return (
    <div className={"memo" + (closed ? " closed" : "") + (hold ? " hold" : "")}>
      <div className="mhd"><span>{title}</span><span className="grow" />{side}</div>
      <div className="prog"><i style={{ width: progress * 100 + "%" }} /></div>
      {!closed && (
        <div className="mbd">
          {/* the full text holds its space so the panels below do not jump while it types */}
          <span className="typed">{text.slice(0, chars)}{chars < text.length && <span className="caret" />}<span className="rest" aria-hidden>{text.slice(chars)}</span></span>
          {note && <div className="note">{note}</div>}
          <div className="from">{t("tut.from")}</div>
        </div>
      )}
    </div>
  );
}

/** Ids in a memo become names, amounts become money. */
const readable = (p: Record<string, string | number>) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "number" ? fmtCash(v, getLang()) : RESEARCH_MAP[v] ? resName(v) : TASK_MAP[v] ? taskName(v) : v]));

/** What the tutorial says about the current step. */
export function Memo() {
  const c = useClient();
  const tut = c.state.tutorial;
  const [doneSeen, setDoneSeen] = useState(false);
  const steps = stepsOf(c.game), now = guide(c.game, c.hold);
  if (tut.mode === "off" || tut.skipped || (tut.done && doneSeen)) return null;
  const text = tut.done ? t(c.state.campaign.era === "tube" ? "tut.done" : "tut.done.transistor") : now ? t("tut." + now.memo + (c.hold ? "" : ".s"), readable(now.params)) : "";
  // Engineering guidance says the same and adds the numbers behind it
  const note = tut.mode === "engineering" && now && now.memo === steps[now.step].id ? t(`tut.${now.memo}.e`) : "";
  const closed = c.ui.tutorialHidden && !c.hold;
  const toggle = () => { c.ui.tutorialHidden = !closed; c.notify(); };
  const side = (
    <>
      {!tut.done && now && <span>{t("tut.step", { n: now.step + 1, m: steps.length })}</span>}
      {tut.done ? <button onClick={() => setDoneSeen(true)}>{t("common.close")}</button> : !c.hold && <button onClick={toggle}>{t(closed ? "tut.show" : "tut.dismiss")}</button>}
    </>
  );
  return <MemoCard title={c.hold ? t("tut.hold.title") : "Memo"} side={side} progress={tut.done || !now ? 1 : now.step / steps.length} text={text} note={note} closed={closed} hold={!!c.hold} />;
}

// ---------- the amber marker ----------

type Box = { left: number; top: number; right: number; bottom: number };
interface Spot {
  id: string;
  box: Box;
  clip: Box | null; // the scrolling list the target sits in; nothing is drawn outside it
  path: string | null; // the target's own outline, when it is not a rectangle
  matrix: string;
  edge: "up" | "down" | null; // scrolled out of view, this way
  memo: Box | null;
}

const plain = (b: Box): Box => ({ left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) });
const scrollers = new WeakMap<Element, Element | null>();
function scrollerOf(el: Element): Element | null {
  const known = scrollers.get(el);
  if (known !== undefined) return known;
  let p = el.parentElement;
  while (p && !/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
  scrollers.set(el, p);
  return p;
}

function measure(targets: string[], view: GridView | null, gridShown: boolean, hold: boolean): Spot | null {
  for (const id of targets) {
    const memoEl = hold ? document.querySelector(".memo") : null, memoClip = memoEl && scrollerOf(memoEl)?.getBoundingClientRect();
    const memo = memoEl ? plain(memoEl.getBoundingClientRect()) : null;
    if (memo && memoClip) { memo.top = Math.max(memo.top, Math.round(memoClip.top)); memo.bottom = Math.max(memo.top, Math.min(memo.bottom, Math.round(memoClip.bottom))); }
    if (id.startsWith("grid:")) {
      const box = gridShown ? view?.moduleRect(id.slice(5)) : null;
      if (box) return { id, box: plain(box), clip: null, path: null, matrix: "", edge: null, memo };
      continue;
    }
    const el = document.querySelector(`[data-tut~="${id}"]`);
    if (!el) continue;
    if (id === "drum") return null; // the drum shows the next place itself
    const box = plain(el.getBoundingClientRect());
    if (box.right <= box.left || box.right < 0 || box.left > window.innerWidth) continue;
    const sc = scrollerOf(el), clip = sc ? plain(sc.getBoundingClientRect()) : null;
    let edge: Spot["edge"] = null;
    if (clip && Math.min(box.bottom, clip.bottom) - Math.max(box.top, clip.top) < Math.min(26, (box.bottom - box.top) * 0.5)) edge = box.top < clip.top ? "up" : "down";
    const shape = el instanceof SVGGElement ? el.querySelector("path") : null, m = shape?.getScreenCTM();
    return { id, box, clip, path: m ? shape!.getAttribute("d") : null, matrix: m ? `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map((v) => v.toFixed(2)).join(" ")})` : "", edge, memo };
  }
  return null;
}

/**
 * The amber marker around whatever the memo is talking about. It takes the target's own shape, follows it while
 * a list scrolls, and points up or down once the target has scrolled out of sight.
 */
export function Spotlight() {
  const c = useClient();
  const { view } = useContext(ViewCtx);
  const tut = c.state.tutorial;
  const off = tut.done || tut.skipped || tut.mode === "off" || (c.ui.tutorialHidden && !c.hold);
  const now = useRef({ targets: [] as string[], view, grid: true, hold: false });
  now.current = { targets: off ? [] : guide(c.game, c.hold)?.targets ?? [], view, grid: c.ui.workspace === "overview", hold: !!c.hold };
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => {
    let raf = 0, last = "null";
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const n = now.current, s = n.targets.length ? measure(n.targets, n.view, n.grid, n.hold) : null, key = JSON.stringify(s);
      if (key !== last) { last = key; setSpot(s); }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  const id = spot?.id, show = () => document.querySelector(`[data-tut~="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  // bring it into view once if it sits in a scrolled list, and again whenever the clock stops for it
  useEffect(() => { if (id) show(); }, [id, c.hold]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!spot) return null;
  const { box: b, clip, edge } = spot, W = window.innerWidth, H = window.innerHeight;
  const above = b.top - 34 > (clip?.top ?? 0);
  return (
    <>
      {c.hold && !edge && !c.state.design && (
        <svg className="spot-dim" aria-hidden>
          <mask id="spot-hole">
            <rect width="100%" height="100%" fill="#fff" />
            {spot.path ? <path d={spot.path} transform={spot.matrix} fill="#000" /> : <rect x={b.left - 5} y={b.top - 5} width={b.right - b.left + 10} height={b.bottom - b.top + 10} rx="8" fill="#000" />}
            {spot.memo && <rect x={spot.memo.left} y={spot.memo.top} width={spot.memo.right - spot.memo.left} height={spot.memo.bottom - spot.memo.top} fill="#000" />}
          </mask>
          <rect width="100%" height="100%" fill="rgba(4,3,2,0.46)" mask="url(#spot-hole)" />
        </svg>
      )}
      {edge ? (
        <button className="spot-edge" style={{ left: (clip!.left + clip!.right) / 2, top: edge === "up" ? clip!.top + 8 : clip!.bottom - 38 }} onClick={show}>{edge === "up" ? "▲" : "▼"} {t(edge === "up" ? "tut.scroll_up" : "tut.scroll_down")}</button>
      ) : (
        <div className="spot-layer" key={spot.id} style={clip ? { clipPath: `inset(${clip.top}px ${W - clip.right}px ${H - clip.bottom}px ${clip.left}px)` } : undefined}>
          {spot.path
            ? <svg className="spot-shape"><path d={spot.path} transform={spot.matrix} vectorEffect="non-scaling-stroke" /></svg>
            : <div className="spot" style={{ left: b.left - 5, top: b.top - 5, width: b.right - b.left + 10, height: b.bottom - b.top + 10 }} />}
          {/* at the top of a list the arrow would cover the next entry, and the frame says enough */}
          {(above || !clip) && <span className={"spot-arrow" + (above ? "" : " below")} style={{ left: (b.left + b.right) / 2, top: above ? b.top - 30 : b.bottom + 8 }}>{above ? "▼" : "▲"}</span>}
        </div>
      )}
    </>
  );
}
