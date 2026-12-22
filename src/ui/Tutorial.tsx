import { useEffect, useState } from "react";
import { t } from "../i18n";
import { TUTORIAL } from "../sim/tutorial";
import { useClient } from "./hooks";
import { audio } from "../audio/audio";

/** Dr. Kessler's memo: pinned to the top of the dock, or floating while the prologue fills the screen. */
export function Memo({ floating = false }: { floating?: boolean }) {
  const c = useClient();
  const tut = c.state.tutorial;
  const [chars, setChars] = useState(0);
  const [doneSeen, setDoneSeen] = useState(false);
  const step = TUTORIAL[tut.step];
  const mode = tut.mode;
  const text = tut.done ? t("tut.done") : step ? t(`tut.${step.id}.${mode === "engineering" ? "e" : "s"}`) : "";
  useEffect(() => { setChars(0); }, [text]);
  useEffect(() => {
    if (chars >= text.length) return;
    const id = setTimeout(() => { setChars((n) => Math.min(text.length, n + 2)); if (chars % 6 === 0) audio.play("typewriter"); }, 16);
    return () => clearTimeout(id);
  }, [chars, text]);
  if (mode === "off" || tut.skipped || (tut.done && doneSeen)) return null;
  const closed = c.ui.tutorialHidden;
  const toggle = () => { c.ui.tutorialHidden = !closed; c.notify(); };
  return (
    <div className={"memo" + (floating ? " floating" : "") + (closed ? " closed" : "")}>
      <div className="mhd">
        <span>Memo</span>
        <span className="grow" />
        {!tut.done && <span>{t("tut.step", { n: tut.step + 1, m: TUTORIAL.length })}</span>}
        {tut.done ? <button onClick={() => setDoneSeen(true)}>{t("common.close")}</button> : <button onClick={toggle}>{t(closed ? "tut.show" : "tut.dismiss")}</button>}
      </div>
      <div className="prog"><i style={{ width: (tut.done ? 1 : tut.step / TUTORIAL.length) * 100 + "%" }} /></div>
      {!closed && (
        <div className="mbd">
          {/* the full text holds its space so the panels below do not jump while it types */}
          <span className="typed">{text.slice(0, chars)}{chars < text.length && <span className="caret" />}<span className="rest" aria-hidden>{text.slice(chars)}</span></span>
          <div className="from">{t("tut.from")}</div>
        </div>
      )}
    </div>
  );
}

const visible = (el: HTMLElement | null): DOMRect | null => {
  if (!el || (el.offsetParent === null && !(el instanceof SVGElement) && getComputedStyle(el).position !== "fixed")) return null;
  const b = el.getBoundingClientRect();
  return b.width > 0 && b.right > 0 && b.left < window.innerWidth && b.bottom > 0 && b.top < window.innerHeight ? b : null;
};

/** The amber frame around whatever the memo is talking about. */
export function Spotlight() {
  const c = useClient();
  const tut = c.state.tutorial;
  const step = TUTORIAL[tut.step];
  const off = tut.done || tut.skipped || tut.mode === "off" || c.ui.tutorialHidden || !step;
  const targets = off ? [] : typeof step.targets === "function" ? step.targets(c.game) : step.targets;
  let found: string | null = null, rect: DOMRect | null = null;
  for (const id of targets) {
    rect = visible(document.querySelector<HTMLElement>(`[data-tut~="${id}"]`));
    if (rect) { found = id; break; }
  }
  // bring it into view once if it sits in a scrolled list
  useEffect(() => { if (found) document.querySelector(`[data-tut~="${found}"]`)?.scrollIntoView({ block: "nearest" }); }, [found]);
  if (!rect) return null;
  return <div className="spot" style={{ left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10 }}><span className="arrow">▼</span></div>;
}
