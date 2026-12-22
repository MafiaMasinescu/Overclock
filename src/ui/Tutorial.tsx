import { useEffect, useState } from "react";
import { t } from "../i18n";
import { TUTORIAL } from "../sim/tutorial";
import { useClient } from "./hooks";
import { audio } from "../audio/audio";

export function Tutorial() {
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
  if (mode === "off" || tut.skipped) return null;
  if (tut.done && doneSeen) return null;
  if (c.ui.tutorialHidden) {
    return <button className="btn sm memo-pill" style={{ zIndex: 450 }} onClick={() => { c.ui.tutorialHidden = false; c.notify(); }}>✎ {t("tut.show")}</button>;
  }
  // spotlight target
  let rect: DOMRect | null = null;
  if (!tut.done && step) for (const id of step.targets) {
    const el = document.querySelector(`[data-tut~="${id}"]`) as HTMLElement | null;
    const box = el?.offsetParent === null ? null : el?.getBoundingClientRect();
    if (box && box.width > 0 && box.right > 0 && box.left < window.innerWidth) { rect = box; break; }
  }
  return (
    <>
      {rect && rect.width > 0 && (
        <div className="spot" style={{ left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10, zIndex: 440 }}>
          <span className="arrow">▼</span>
        </div>
      )}
      <div className={"memo" + (c.state.prologue.phase !== "done" || c.state.tutorial.step <= 2 || c.ui.workspace !== "build" ? " pro" : "")} style={{ zIndex: 450 }}>
        <div className="mhd">
          <span>MEMO</span>
          <span className="grow" />
          {!tut.done && <span>{t("tut.step", { n: tut.step + 1, m: TUTORIAL.length })}</span>}
          {tut.done ? <button onClick={() => setDoneSeen(true)}>✓</button> : <button onClick={() => { c.ui.tutorialHidden = true; c.notify(); }}>{t("tut.dismiss")}</button>}
        </div>
        <div className="prog"><i style={{ width: (tut.done ? 1 : tut.step / TUTORIAL.length) * 100 + "%" }} /></div>
        <div className="mbd">
          {text.slice(0, chars)}{chars < text.length && <span className="caret" />}
          <div className="from">— {t("tut.from")}</div>
        </div>
      </div>
    </>
  );
}
