import { useEffect, useRef } from "react";
import { t } from "../i18n";
import { shareOn, STEP_TICKS, straggler, SYNC, syncOf } from "../sim/sync";
import type { ClusterInfo, OcProfile } from "../sim/types";
import { useClient } from "./hooks";

const PROFILES: OcProfile[] = ["eco", "balanced", "boost", "manual"];
const ISLES = ["#3fe6cc", "#7fb8ff", "#c9a4ff", "#ffc96a", "#ff9ab8", "#a6ff8a"];

/** The timing chart: one lane for each accelerator, work and waiting along the step, and a bright strip where they compare notes. */
export function Timeline({ cl, active, locked, onPick }: { cl: ClusterInfo; active: OcProfile; locked: boolean; onPick: (p: OcProfile) => void }) {
  const c = useClient(), ref = useRef<HTMLCanvasElement>(null), g0 = c.game, tick = c.state.tick;
  const share = shareOn(g0, cl), y = syncOf(g0, cl, share || SYNC.typical), learns = share > 0, solo = y.runners.length === 0, lim = g0.era.heat, hot = cl.maxTempC;
  const lanes = solo ? cl.computeIds.map((id) => ({ id, busy: 1, island: 1, speed: 1 })) : [...y.runners].sort((a, b) => a.island - b.island), talk = solo ? 0 : y.talk;
  const last = y.runners.length > 1 ? y.runners.reduce((a, r) => (r.speed < a.speed ? r : a)).id : null, busy = learns || (solo && g0.activeTasks().some((k) => k.clusterId === cl.id && k.status === "active"));
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = 300, H = 118, g = cv.getContext("2d")!;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#061010"; g.fillRect(0, 0, W, H);
    const step = 118, at = busy ? (tick % STEP_TICKS) / STEP_TICKS : 0, from = -at * step - 18, n = Math.max(1, lanes.length), lh = Math.min(17, (H - 10) / n), top = (H - lh * n) / 2;
    for (let k = 0; k < 4; k++) {
      const x = from + k * step;
      g.strokeStyle = "rgba(140,220,210,0.16)"; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, H); g.stroke();
      lanes.forEach((r, i) => {
        const Y = top + i * lh + 1.5, h = Math.max(2, lh - 3), w = r.busy * step, col = ISLES[r.island % ISLES.length];
        g.fillStyle = "rgba(255,190,110,0.10)"; g.fillRect(x, Y, step * (1 - talk), h);
        // waiting is hatched, so that the eye finds it first
        const gap = step * (1 - talk) - w;
        if (gap > 1) { g.save(); g.beginPath(); g.rect(x + w, Y, gap, h); g.clip(); g.strokeStyle = "rgba(255,176,90,0.75)"; g.lineWidth = 1; for (let q = -h; q < gap + h; q += 4.5) { g.beginPath(); g.moveTo(x + w + q, Y + h); g.lineTo(x + w + q + h, Y); g.stroke(); } g.restore(); }
        const f = g.createLinearGradient(0, Y, 0, Y + h); f.addColorStop(0, col); f.addColorStop(1, col + "88"); g.globalAlpha = busy ? 1 : 0.4; g.fillStyle = f; g.fillRect(x + 0.8, Y, Math.max(0, w - 0.8), h);
        if (r.id === last) { g.strokeStyle = "#ffffff"; g.lineWidth = 1.2; g.strokeRect(x + 1.4, Y + 0.6, Math.max(0, w - 2), h - 1.2); }
        g.globalAlpha = 1;
      });
      if (talk > 0) { const X = x + step * (1 - talk); g.globalAlpha = busy ? 1 : 0.4; const f = g.createLinearGradient(X, 0, X + step * talk, 0); f.addColorStop(0, "rgba(214,255,248,0.15)"); f.addColorStop(0.5, "rgba(236,255,252,0.85)"); f.addColorStop(1, "rgba(214,255,248,0.15)"); g.fillStyle = f; g.fillRect(X, top, Math.max(1, step * talk), lh * n); g.globalAlpha = 1; }
    }
    if (last) { const i = lanes.findIndex((r) => r.id === last), Y = top + i * lh + lh / 2; g.font = "700 9.5px 'IBM Plex Mono', monospace"; g.textBaseline = "middle"; g.textAlign = "left"; const s = t("sync.last"), w = g.measureText(s).width; g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(4, Y - 6.5, w + 8, 13, 2); g.fill(); g.fillStyle = "#062220"; g.fillText(s, 8, Y + 0.5); }
  });
  const wait = solo ? 0 : Math.max(0, 1 - talk - lanes.reduce((a, r) => a + r.busy, 0) / Math.max(1, lanes.length));
  return (
    <div className={"tline" + (locked ? " locked" : "")} role="radiogroup" aria-label={t("insp.overclock")}>
      <div className="tline-top"><b>{solo ? t("sync.solo") : learns ? t("sync.training") : t("sync.idle")}</b></div>
      <canvas ref={ref} data-tut="sync-chart" />
      <div className="tline-read">
        <div data-tut="sync-pace" className={learns && y.rhythm < 0.6 ? "bad" : learns && y.rhythm < 0.75 ? "warn" : ""} title={t("sync.pace_hint")}><span>{t("sync.pace")}</span><b>{solo || !learns ? "—" : Math.round(y.rhythm * 100) + "%"}</b></div>
        <div className={learns && wait > 0.2 ? "warn" : ""}><span>{t("sync.waiting")}</span><b>{solo || !learns ? "—" : Math.round(wait * 100) + "%"}</b></div>
        <div className={hot >= lim.critical ? "bad" : hot >= lim.warning ? "warn" : ""}><span>{t("desk.heat")}</span><b>{hot.toFixed(0)}°C</b></div>
      </div>
      <div className="tline-keys">{PROFILES.map((p) => <button key={p} role="radio" aria-checked={active === p} data-tut={"oc-" + p} disabled={locked} className={"k-" + p + (active === p ? " on" : "")} onClick={() => onPick(p)}>{t("insp.oc." + p)}</button>)}</div>
    </div>
  );
}

/** One line per island, and the one sentence that says what holds the group back most. */
export function Islands({ cl }: { cl: ClusterInfo }) {
  const c = useClient(), topo = c.game.topology(), now = shareOn(c.game, cl), learns = now > 0, share = now || SYNC.typical, y = syncOf(c.game, cl, share);
  if (!y.runners.length) return null;
  const late = straggler(c.game, cl, share), lone = y.runners.filter((r) => !topo.islands[r.id]).length, split = y.islands > 1 && y.talk > 0.12;
  const rows = [...new Set(y.runners.map((r) => r.island))].map((i) => { const own = y.runners.filter((r) => r.island === i); return { i, own, at: own.reduce((a, r) => a + r.busy, 0) / own.length, hub: topo.islands[own[0].id] }; });
  const p = Math.round(late.gain * 100), say = y.runners.length < 2 ? t("sync.one") : p >= 3 ? t("sync.faster", { p }) : lone > 0 ? t("sync.lone", { n: lone }) : split ? t("sync.split", { n: y.islands, p: Math.round(y.talk * 100) }) : learns ? t("sync.good") : null;
  let n = 0;
  return (
    <div className="mf-lines one">
      {rows.map(({ i, own, at, hub }) => <div key={i}><span>{hub ? t("sync.island", { n: ++n }) : t("sync.alone")}</span><button className={"mf-chip " + (!hub && y.runners.length > 1 ? "rewinding" : "reading")} style={{ ["--isle" as string]: ISLES[i % ISLES.length] }} onClick={() => c.select({ kind: "module", id: hub ?? own[0].id })}><i style={{ ["--p" as string]: at }} />{t(!learns ? "sync.racks_idle" : own.length === 1 ? "sync.racks_one" : "sync.racks", { n: own.length, p: Math.round(at * 100) })}</button></div>)}
      {say && <p className={"mf-say" + (y.runners.length > 1 && (p >= 3 || lone > 0) ? " bad" : "")}>{p >= 3 && late.id ? <button className="tline-late" onClick={() => c.select({ kind: "module", id: late.id! })}>{say}</button> : say}</p>}
    </div>
  );
}
