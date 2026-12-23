import { t, modName, getLang } from "../i18n";
import { fmtCash, fmtDuration, fmtFlops, fmtTemp, fmtW } from "../sim/format";
import { answerTelegram, AT_LEAST, directiveMet, directiveValue, DIRECTIVE_RULES } from "../sim/incidents";
import type { TelegramKind } from "../sim/types";
import { useClient } from "./hooks";

const amount = (k: TelegramKind, v: number) => (k === "rush" || k === "queue" ? fmtFlops(v) : k === "press" ? fmtTemp(v) : k === "grid" ? fmtW(v) : Math.round(v) + "%");

/** Telegrams offer short jobs; the accepted one stays pinned here until it is won or lost. */
export function Wire() {
  const c = useClient();
  const s = c.state, I = s.incidents, lang = getLang();
  const tg = I.telegram, d = I.directive;
  if (s.prologue.phase !== "done") return null;
  if (d) {
    const v = directiveValue(c.game, d), met = directiveMet(c.game, d), p = d.held / d.need, left = (d.endTick - s.tick) / 10, C = 2 * Math.PI * 24;
    return (
      <div className={"directive" + (met ? " met" : "") + (left < 30 ? " late" : "")}>
        <svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="24" /><circle cx="30" cy="30" r="24" className="p" strokeDasharray={`${C * p} ${C}`} transform="rotate(-90 30 30)" /><text x="30" y="34" textAnchor="middle">{Math.ceil((d.need - d.held) / 10)}s</text></svg>
        <div>
          <b>{t("wire." + d.kind + ".title")}</b>
          <span className="v">{amount(d.kind, v)} <i>{AT_LEAST.includes(d.kind) ? "≥" : "≤"} {amount(d.kind, d.target)}</i></span>
          <span className="h">{t("wire." + d.kind + ".hint")}</span>
        </div>
        <span className="t">{fmtDuration(left)}<em>{fmtCash(d.reward, lang)}</em></span>
      </div>
    );
  }
  if (!tg) return null;
  const R = tg.kind === "surplus" ? null : DIRECTIVE_RULES[tg.kind];
  const left = (tg.expiresTick - s.tick) / (tg.expiresTick - tg.arrivedTick);
  return (
    <div className="telegram" key={tg.arrivedTick}>
      <div className="tg-h"><b>{s.campaign.era === "tube" ? "TELEGRAM" : t("wire.h")}</b><span>{t("wire.no", { n: I.directivesDone + I.directivesFailed + 41 })}</span></div>
      <p>{t("wire." + tg.kind + ".body", { x: amount(tg.kind, tg.target).toUpperCase(), need: R?.need ?? 0, win: R?.window ?? 0, pay: fmtCash(tg.reward, lang), module: tg.module ? modName(tg.module).toUpperCase() : "" }).split(" STOP").filter(Boolean).map((l, i) => <span key={i}>{l.trim()} <i>STOP</i></span>)}</p>
      <div className="tg-f">
        <button className="yes" onClick={() => c.cmd(answerTelegram(c.game, true), "typewriter")}>{tg.kind === "surplus" ? t("wire.buy", { x: fmtCash(tg.reward, lang) }) : t("wire.accept")}</button>
        <button onClick={() => c.cmd(answerTelegram(c.game, false), "click")}>{t("wire.ignore")}</button>
      </div>
      <div className="tg-t"><i style={{ width: Math.max(0, left) * 100 + "%" }} /></div>
    </div>
  );
}
