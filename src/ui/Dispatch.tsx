import { useEffect, useRef } from "react";
import { t } from "../i18n";
import { fmtFlops } from "../sim/format";
import type { ClusterInfo, OcProfile } from "../sim/types";
import { peakOn, withoutZone, worstCase, zoneLabel } from "../sim/traffic";
import { useClient } from "./hooks";

const PROFILES: OcProfile[] = ["eco", "balanced", "boost", "manual"];

/** The dispatcher's screen: visitors against capacity, what is left if the worst distributor fails, and the four speed keys. */
export function Dispatch({ cl, active, locked, onPick }: { cl: ClusterInfo; active: OcProfile; locked: boolean; onPick: (p: OcProfile) => void }) {
  const c = useClient(), ref = useRef<HTMLCanvasElement>(null), T = c.state.traffic, o = T.outage, tick = c.state.tick;
  const peak = peakOn(c.game, cl.id), worst = worstCase(c.game, cl), spare = peak > 0 ? (worst.left * cl.available) / peak : worst.left, n = T.history.length, last = T.history[n - 1];
  const key = n + ":" + (last?.join() ?? "") + ":" + Math.round(cl.available / 1e6) + ":" + tick % 5;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = 300, H = 118, g = cv.getContext("2d")!;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#050b13"; g.fillRect(0, 0, W, H);
    const hist = T.history.slice(-150), top = Math.max(1, cl.available, peak, ...hist.map((x) => x[0])) * 1.12, X = (i: number) => W - (hist.length - 1 - i) * 2, Y = (v: number) => H - 6 - (v / top) * (H - 14);
    g.strokeStyle = "rgba(110,170,240,0.12)"; g.lineWidth = 1; g.beginPath(); for (let k = 1; k < 4; k++) { g.moveTo(0, Math.round((H / 4) * k) + 0.5); g.lineTo(W, Math.round((H / 4) * k) + 0.5); } g.stroke();
    // what a failure would leave, as ground to stand on
    if (cl.available > 0) { g.fillStyle = "rgba(90,170,255,0.10)"; g.fillRect(0, Y(cl.available * worst.left), W, H); g.strokeStyle = "rgba(150,205,255,0.75)"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, Y(cl.available)); g.lineTo(W, Y(cl.available)); g.stroke(); g.setLineDash([]); }
    if (hist.length > 1) {
      const area = (from: 0 | 1, base: ((i: number) => number), color: string) => { g.fillStyle = color; g.beginPath(); hist.forEach((v, i) => (i ? g.lineTo(X(i), Y(v[from])) : g.moveTo(X(i), Y(v[from])))); for (let i = hist.length - 1; i >= 0; i--) g.lineTo(X(i), base(i)); g.fill(); };
      area(0, (i) => Y(hist[i][1]), "rgba(255,80,60,0.85)");
      area(1, () => H, "rgba(70,140,255,0.42)");
      g.strokeStyle = "#e6f2ff"; g.lineWidth = 1.6; g.shadowColor = "#7fbcff"; g.shadowBlur = 6; g.beginPath(); hist.forEach((v, i) => (i ? g.lineTo(X(i), Y(v[0])) : g.moveTo(X(i), Y(v[0])))); g.stroke(); g.shadowBlur = 0;
    }
    g.font = "600 9.5px 'IBM Plex Mono', monospace"; g.textBaseline = "top"; g.fillStyle = "rgba(170,212,255,0.9)"; g.textAlign = "left"; if (cl.available > 0) g.fillText(t("traffic.capacity"), 5, Math.max(2, Y(cl.available) - 12)); if (worst.left > 0.12) { g.fillStyle = "rgba(130,180,235,0.75)"; g.fillText(t("traffic.safe"), 5, Y(cl.available * worst.left) + 3); }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const lim = c.game.era.heat, hot = cl.maxTempC, up = T.demand > 0 ? T.smooth : null;
  const cut = o && c.game.topology().zoneList.includes(o.zone) ? (tick < o.from ? t("traffic.soon", { z: zoneLabel(c.game, o.zone), n: Math.ceil((o.from - tick) / 10) }) : t("traffic.dark", { z: zoneLabel(c.game, o.zone), n: Math.max(0, Math.ceil((o.until - tick) / 10)) })) : null;
  return (
    <div className={"noc" + (locked ? " locked" : "") + (cut ? " alarm" : "")} role="radiogroup" aria-label={t("insp.overclock")}>
      <div className="noc-top"><b>{cut ?? t("traffic.normal")}</b><span>{fmtFlops(T.demand, 1)}</span></div>
      <canvas ref={ref} data-tut="traffic-chart" />
      <div className="noc-read">
        <div className={up !== null && up < 0.98 ? "bad" : ""}><span>{t("traffic.answered")}</span><b>{up === null ? "—" : (up * 100).toFixed(up > 0.995 ? 0 : 1) + "%"}</b></div>
        <div data-tut="traffic-reserve" className={spare < 0.999 ? (spare < 0.5 ? "bad" : "warn") : ""} title={t("traffic.reserve_hint")}><span>{t("traffic.reserve")}</span><b>{Math.min(999, Math.round(spare * 100))}%</b></div>
        <div className={hot >= lim.critical ? "bad" : hot >= lim.warning ? "warn" : ""}><span>{t("desk.heat")}</span><b>{hot.toFixed(0)}°C</b></div>
      </div>
      <div className="noc-keys">{PROFILES.map((p) => <button key={p} role="radio" aria-checked={active === p} data-tut={"oc-" + p} disabled={locked} className={"k-" + p + (active === p ? " on" : "")} onClick={() => onPick(p)}>{t("insp.oc." + p)}</button>)}</div>
    </div>
  );
}

/** One line per distributor: what hangs on it, and what the cluster can still do without it. */
export function Zones({ cl }: { cl: ClusterInfo }) {
  const c = useClient(), topo = c.game.topology(), o = c.state.traffic.outage;
  const list = topo.zoneList.map((z) => ({ z, n: cl.moduleIds.filter((id) => topo.zones[id] === z).length })).filter((x) => x.n > 0), none = cl.moduleIds.filter((id) => !topo.zones[id]).length;
  if (!list.length) return <p className="mf-say bad">{t("traffic.no_zone")}</p>;
  return (
    <div className="mf-lines one">
      {list.map(({ z, n }) => {
        const left = withoutZone(c.game, cl, z), dark = o?.zone === z && c.state.tick >= o.from;
        return <div key={z}><span>{t("traffic.zone", { n: zoneLabel(c.game, z) })}</span><button className={"mf-chip " + (dark ? "loose" : left > 0 ? "reading" : "rewinding")} onClick={() => c.select({ kind: "module", id: z })}><i style={{ ["--p" as string]: left }} />{dark ? t("traffic.off") : left > 0 ? t("traffic.left", { n, p: Math.round(left * 100) }) : t("traffic.all_gone", { n })}</button></div>;
      })}
      <p className={"mf-say" + (list.length < 2 || none ? " bad" : "")}>{none ? t("traffic.unzoned", { n: none }) : list.length < 2 ? t("traffic.single") : t("traffic.shared")}</p>
    </div>
  );
}
