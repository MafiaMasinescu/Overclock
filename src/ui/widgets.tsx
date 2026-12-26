import { useEffect, useRef } from "react";
import { t } from "../i18n";
import { TIERS, tiersBy } from "../sim/content";
import type { EraId, TaskTag } from "../sim/types";
import { useClient } from "./hooks";

// ---------- hardware tiers ----------

const TIER_COLOR: Record<EraId, string> = { tube: "#ff9d4a", transistor: "#6fe0b4" };
const tierNo = (era: EraId) => t("tier.n", { n: TIERS.indexOf(era) + 1 });
export const tierName = (era: EraId) => tierNo(era) + " · " + t("tier." + era);
/** The tiers reached so far. With a single one there is nothing to separate, and nothing about tiers is shown. */
export const useTiers = () => tiersBy(useClient().state.campaign.era);

/** Shows all hardware or one tier of it. */
export function TierSwitch({ value, onPick, short = false, tut = false }: { value: EraId | null; onPick: (era: EraId | null) => void; short?: boolean; tut?: boolean }) {
  const tiers = useTiers();
  if (tiers.length < 2) return null;
  return (
    <div className="tiers" role="group" aria-label={t("tier.label")}>
      <button className={value ? "" : "on"} aria-pressed={!value} onClick={() => onPick(null)}>{t("tier.all")}</button>
      {tiers.map((e) => <button key={e} data-tut={tut ? "tier-" + e : undefined} className={value === e ? "on" : ""} style={{ ["--k" as string]: TIER_COLOR[e] }} aria-pressed={value === e} onClick={() => onPick(e)}><i />{short ? tierNo(e) : tierName(e)}</button>)}
    </div>
  );
}

/** The line above the parts of one tier. */
export function TierHead({ era }: { era: EraId }) {
  return <div className="tier-h" style={{ ["--k" as string]: TIER_COLOR[era] }}><i /><b>{tierName(era)}</b><span>{t("res.era_" + era)}</span></div>;
}

/** Tiny canvas line chart, redrawn when data length/last value change. */
export function Spark({ data, color, max, min = 0, height = 34, fill = true, ref2, ref2color }: { data: number[]; color: string; max?: number; min?: number; height?: number; fill?: boolean; ref2?: number[]; ref2color?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const key = data.length + ":" + (data[data.length - 1] ?? 0).toFixed(2) + ":" + (ref2?.[ref2.length - 1] ?? 0).toFixed(1);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || 200, h = height;
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const all = ref2 ? data.concat(ref2) : data;
    const mx = max ?? Math.max(1e-9, ...all) * 1.1;
    const n = data.length;
    if (n < 2) return;
    const X = (i: number, len: number) => (i / (len - 1)) * w;
    const Y = (v: number) => h - 2 - ((v - min) / (mx - min || 1)) * (h - 4);
    g.strokeStyle = "rgba(90,70,40,0.35)";
    g.lineWidth = 1;
    for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(0, (h / 3) * k); g.lineTo(w, (h / 3) * k); g.stroke(); }
    if (ref2 && ref2.length > 1) {
      g.strokeStyle = ref2color ?? "rgba(255,255,255,0.3)";
      g.setLineDash([3, 3]);
      g.beginPath();
      ref2.forEach((v, i) => (i ? g.lineTo(X(i, ref2.length), Y(v)) : g.moveTo(X(i, ref2.length), Y(v))));
      g.stroke();
      g.setLineDash([]);
    }
    g.beginPath();
    data.forEach((v, i) => (i ? g.lineTo(X(i, n), Y(v)) : g.moveTo(X(i, n), Y(v))));
    g.strokeStyle = color;
    g.lineWidth = 1.5;
    g.shadowColor = color;
    g.shadowBlur = 6;
    g.stroke();
    g.shadowBlur = 0;
    if (fill) {
      g.lineTo(w, h); g.lineTo(0, h); g.closePath();
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, color + "55"); grd.addColorStop(1, color + "00");
      g.fillStyle = grd; g.fill();
    }
    g.fillStyle = color;
    g.beginPath(); g.arc(X(n - 1, n), Y(data[n - 1]), 2.2, 0, Math.PI * 2); g.fill();
  }, [key, height, color]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={cv} style={{ height }} />;
}

const TAG_FAMILY: Record<string, string> = {
  serial: "", parallel: "", vector: "", "memory-heavy": "", bandwidth: "", latency: "",
  burst: "op", sustained: "op", "time-sensitive": "op", "multi-phase": "op", io: "op",
  thermal: "risk", "high-precision": "risk", secret: "risk",
  "research-unlock": "prog", historical: "prog",
};

/** A tag. Hover for one sentence, click for the full explanation. */
export function TagChip({ tag }: { tag: TaskTag }) {
  const c = useClient();
  return (
    <button className={"tagc " + (TAG_FAMILY[tag] ?? "")} title={t("tagd." + tag)} onClick={(e) => { e.stopPropagation(); c.ui.infoTag = tag; c.notify(); }}>
      {t("tag." + tag)}
    </button>
  );
}

/** Smoothly converging number for headline readouts (advances on each store render, ~8 Hz). */
export function useTween(v: number): number {
  const ref = useRef(v);
  const d = v - ref.current;
  ref.current = Math.abs(d) < Math.max(0.5, Math.abs(v) * 0.002) ? v : ref.current + d * 0.45;
  return ref.current;
}

export function Bar({ value, className = "", deadline }: { value: number; className?: string; deadline?: number | null }) {
  return (
    <div className={"bar " + className}>
      <i style={{ width: Math.max(0, Math.min(1, value)) * 100 + "%" }} />
      {deadline != null && deadline >= 0 && deadline <= 1 && <span className="dl" style={{ left: deadline * 100 + "%" }} />}
    </div>
  );
}

export function Thumb({ src, size }: { src?: string; size?: number }) {
  return src ? <img className="modthumb" src={src} alt="" draggable={false} style={size ? { width: size, height: size } : undefined} /> : <span className="modthumb" />;
}
