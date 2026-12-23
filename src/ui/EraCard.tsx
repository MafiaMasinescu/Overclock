import { useEffect, useMemo, useRef } from "react";
import { getLang, modName, t } from "../i18n";
import { fmtCash, fmtDuration, fmtW } from "../sim/format";
import { MODULE_MAP, TASK_MAP } from "../sim/content";
import { TILE } from "../render/paint";
import { EDGE, WALL } from "../render/room";
import { ROOMS } from "../render/rooms";
import { audio } from "../audio/audio";
import { useCanvasLoop } from "./Cinematics";
import { useClient } from "./hooks";

/** The lights of the next hall come on one row at a time, over what the player keeps and what stays behind. */
export function EraCard() {
  const c = useClient(), s = c.state, era = c.game.era, lang = getLang();
  const W = s.facility.width * TILE, H = s.facility.height * TILE;
  const room = useMemo(() => ({ floor: ROOMS[era.id].bake(s.facility.width, s.facility.height, TILE), beam: ROOMS[era.id].beam() }), [era.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = ROOMS[era.id], heard = useRef(0);
  const on = (i: number, tt: number): number => { const a = tt - 0.9 - i * 0.62; return a < 0 ? 0 : a > 0.55 ? 1 : Math.sin(a * 70) * Math.sin(a * 23 + i) > 0.15 ? 0.9 : 0.08; };
  const ref = useCanvasLoop((g, w, h, tt) => {
    g.fillStyle = "#020405"; g.fillRect(0, 0, w, h);
    const k = Math.max(w / (W + EDGE * 2), h / (H + WALL + EDGE)) * (1.06 - Math.min(0.06, tt * 0.006));
    const lights = look.beams.map((_, i) => on(i, tt)), mean = lights.reduce((a, b) => a + b, 0) / lights.length;
    g.save(); g.translate(w / 2, h * 0.02); g.scale(k, k); g.translate(-W / 2, WALL);
    g.globalAlpha = 0.05 + mean * 0.75; g.drawImage(room.floor, -EDGE, -WALL, W + EDGE * 2, H + WALL + EDGE);
    g.globalCompositeOperation = "lighter";
    lights.forEach((v, i) => { g.globalAlpha = v * 0.34; g.drawImage(room.beam, look.beams[i] * TILE + look.size.dx, look.size.y, look.size.w, look.size.h); });
    g.restore();
    const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, "rgba(2,5,7,0.05)"); v.addColorStop(0.35, "rgba(2,5,7,0.55)"); v.addColorStop(1, "rgba(2,5,7,0.94)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
    const lit = lights.filter((x) => x === 1).length;
    if (lit > heard.current) { heard.current = lit; audio.play("relay"); }
  });
  const close = () => { c.ui.eraOpen = false; audio.play("apply"); c.notify(); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Enter") close(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const before = s.museum[s.museum.length - 1], ops = TASK_MAP["task-weather-pilot"].phases[0].ops, board = era.core.map((id) => MODULE_MAP[id]).find((m) => m.computeFlops > 0)!, cpu = board.computeFlops;
  const key = "era." + era.id + ".";
  return (
    <div className="reveal eracard">
      <canvas ref={ref} />
      <div className="content">
        <div className="kick">{t("era.kicker")}</div>
        <div className="date">{t(key + "date")}</div>
        <h1>{t(key + "title")}</h1>
        <p className="l1">{t(key + "l1")}</p>
        {before && before.useful > 0 && <p className="l2">{t(key + "l2", { then: fmtDuration(ops / before.useful), now: fmtDuration(Math.max(1, Math.round(ops / cpu))), thenW: fmtW(before.peakPowerW), nowW: fmtW(board.loadW) })}</p>}
        <p className="l3">{t(key + "l3")}</p>
        <div className="deal">
          <div><span>{t("era.keep")}</span>{t("era.keep_v")}</div>
          <div><span>{t("era.leave")}</span>{t("era.leave_v")}</div>
          <div className="gift"><span>{t("era.gift")}</span>{s.campaign.legacy.length ? t("era.gift_v", { list: s.campaign.legacy.map(modName).join(" + ") }) : t("era.gift_none")}</div>
          <div><span>{t("era.budget")}</span><b>{fmtCash(s.economy.cash, lang)}</b></div>
        </div>
        <div className="acts"><button className="btn cyan" onClick={close}>{t("era.go")}</button></div>
      </div>
    </div>
  );
}
