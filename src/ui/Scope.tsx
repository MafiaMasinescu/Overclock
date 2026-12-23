import { useEffect, useRef } from "react";
import { t } from "../i18n";
import { canCorrect, circuitOn, coherenceOf, helium, QUANTUM, setCorrection, setPieces, settingOf } from "../sim/quantum";
import type { ClusterInfo, OcProfile } from "../sim/types";
import { useClient } from "./hooks";

const PROFILES: OcProfile[] = ["eco", "balanced", "boost", "manual"];

/** The oscilloscope: what the chips still remember, where the circuit ends on that curve, and the two things that move the end. */
export function Scope({ cl, active, locked, onPick }: { cl: ClusterInfo; active: OcProfile; locked: boolean; onPick: (p: OcProfile) => void }) {
  const c = useClient(), ref = useRef<HTMLCanvasElement>(null), g0 = c.game, tick = c.state.tick, now = circuitOn(g0, cl), set = settingOf(g0, cl.id), y = coherenceOf(g0, cl, now || QUANTUM.typical), lim = g0.era.heat, hot = cl.maxTempC;
  const auto = g0.hasFeature("compiler"), at = QUANTUM.pieces.indexOf(set.pieces), can = canCorrect(g0, cl), learned = g0.hasFeature("error-correction");
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = 300, H = 126, g = cv.getContext("2d")!;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#0a0716"; g.fillRect(0, 0, W, H);
    const base = H - 22, top = 8, range = Math.max(8, y.memory * 1.7, y.piece * 1.25), X = (us: number) => 6 + (us / range) * (W - 12), Y = (v: number) => base - v * (base - top), keep = (us: number) => (y.memory > 0 ? Math.exp(-us / y.memory) : us > 0 ? 0 : 1);
    g.strokeStyle = "rgba(183,155,255,0.13)"; g.lineWidth = 1; g.beginPath(); for (let k = 0; k <= 10; k++) { const x = Math.round(6 + (k * (W - 12)) / 10) + 0.5; g.moveTo(x, top); g.lineTo(x, base); } for (let k = 0; k <= 4; k++) { const v = Math.round(top + (k * (base - top)) / 4) + 0.5; g.moveTo(6, v); g.lineTo(W - 6, v); } g.stroke();
    const end = X(y.piece), col = y.valid > 0.7 ? "142,255,200" : y.valid > 0.4 ? "255,208,122" : "255,122,140";
    const curve = (to: number) => { for (let x = 6; x <= to; x += 2) { const v = Y(keep(((x - 6) / (W - 12)) * range)); if (x > 6) g.lineTo(x, v); else g.moveTo(x, v); } };
    g.beginPath(); curve(end); g.lineTo(end, base); g.lineTo(6, base); g.closePath(); const f = g.createLinearGradient(0, top, 0, base); f.addColorStop(0, `rgba(${col},0.42)`); f.addColorStop(1, `rgba(${col},0.06)`); g.fillStyle = f; g.fill();
    g.beginPath(); curve(W - 6); g.strokeStyle = "#cbb6ff"; g.lineWidth = 2; g.shadowColor = "#9a70ff"; g.shadowBlur = 9; g.stroke(); g.shadowBlur = 0;
    // the run sweeping along the piece
    if (now) { const q = ((tick % 17) / 17) * y.piece, v = keep(q); g.fillStyle = "#ffffff"; g.shadowColor = "#cbb6ff"; g.shadowBlur = 10; g.beginPath(); g.arc(X(q), Y(v), 2.6, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0; }
    g.strokeStyle = `rgb(${col})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(end, top); g.lineTo(end, base); g.stroke(); g.fillStyle = `rgb(${col})`; g.beginPath(); g.arc(end, Y(keep(y.piece)), 3.4, 0, Math.PI * 2); g.fill();
    g.font = "700 10px 'IBM Plex Mono', monospace"; g.textBaseline = "top"; g.textAlign = end > W * 0.6 ? "right" : "left"; g.fillText(`${Math.round(y.piece)} µs`, end + (end > W * 0.6 ? -5 : 5), top + 1);
    // the whole circuit, and where it is cut
    const n = set.pieces, bw = (W - 12) / n; for (let k = 0; k < n; k++) { g.fillStyle = k ? "rgba(203,182,255,0.32)" : `rgba(${col},0.85)`; g.beginPath(); g.roundRect(6 + k * bw + (k ? 1.5 : 0), H - 15, bw - (k < n - 1 ? 1.5 : 0) - (k ? 1.5 : 0), 9, 2); g.fill(); }
  });
  const have = y.classic + (set.correct ? Math.min(y.decodes, y.decoding) : 0), need = y.stitching + y.decoding, full = Math.max(have, need, 1), over = need > have * 1.001;
  return (
    <div className={"scope" + (locked ? " locked" : "")}>
      <div className="scope-top"><b>{now ? t("scope.run") : t("scope.idle")}</b><span>{Math.round(y.length)} µs</span></div>
      <canvas ref={ref} data-tut="scope" />
      <div className="scope-read">
        <div className={y.valid < 0.4 ? "bad" : y.valid < 0.7 ? "warn" : ""} title={t("scope.valid_hint")}><span>{t("scope.valid")}</span><b>{Math.round(y.valid * 100)}%</b></div>
        <div title={t("scope.memory_hint")}><span>{t("scope.memory")}</span><b>{Math.round(y.memory)} µs</b></div>
        <div className={hot >= lim.critical ? "bad" : hot >= lim.warning ? "warn" : ""}><span>{t("desk.heat")}</span><b>{hot.toFixed(0)}°C</b></div>
      </div>
      <div className="scope-cut">
        <span>{t("scope.pieces")}</span>
        <button disabled={auto || at <= 0} aria-label={t("scope.fewer")} onClick={() => c.cmd(setPieces(g0, cl.id, QUANTUM.pieces[at - 1]), "click")}>−</button><b>{set.pieces}</b>
        <button data-tut="scope-more" disabled={auto || at >= QUANTUM.pieces.length - 1} aria-label={t("scope.more")} onClick={() => c.cmd(setPieces(g0, cl.id, QUANTUM.pieces[at + 1]), "click")}>+</button>
        {learned && <button className={"scope-fix" + (set.correct ? " on" : "")} role="switch" aria-checked={set.correct} disabled={auto || !can} title={can ? t("scope.correct_hint") : t("reason.needs-syndrome-memory")} onClick={() => c.cmd(setCorrection(g0, cl.id, !set.correct), "relay")}><i />{t("scope.correct")}</button>}
      </div>
      {auto && <p className="scope-auto">{t("scope.auto")}</p>}
      <div className={"scope-load" + (over ? " over" : "")}>
        <span>{t("scope.load")}</span>
        <div><i className="s" style={{ width: `${(y.stitching / full) * 100}%` }} /><i className="d" style={{ width: `${(y.decoding / full) * 100}%` }} /><u style={{ left: `${(have / full) * 100}%` }} /></div>
        <small>{y.stitching > 0 && <em className="s">{t("scope.stitch")}</em>}{y.decoding > 0 && <em className="d">{t("scope.decode")}</em>}</small>
      </div>
      <div className="scope-keys" role="radiogroup" aria-label={t("insp.overclock")}>{PROFILES.map((p) => <button key={p} role="radio" aria-checked={active === p} data-tut={"oc-" + p} disabled={locked} className={"k-" + p + (active === p ? " on" : "")} onClick={() => onPick(p)}>{t("insp.oc." + p)}</button>)}</div>
    </div>
  );
}

/** Helium, and the one sentence that says what the chips suffer from most. */
export function Cold({ cl }: { cl: ClusterInfo }) {
  const c = useClient(), g = c.game, now = circuitOn(g, cl), y = coherenceOf(g, cl, now || QUANTUM.typical), He = helium(g);
  const out = y.qpus - y.cold, decoding = y.decoding > y.decodes && y.decoding > y.stitching;
  const bad = out > 0 ? t("scope.uncold", { n: out }) : y.chill < 0.98 ? t("scope.warm") : y.shaken ? t("scope.shaken", { n: y.shaken }) : now && y.keeps < 0.97 ? t(decoding ? "scope.late_decode" : "scope.late") : now && y.piece > y.memory * 0.9 ? t(canCorrect(g, cl) && y.spare === 1 ? "scope.long_correct" : "scope.long") : null;
  const pump = Object.values(c.state.facility.live.modules).find((m) => m.defId === "compressor");
  return (
    <div className="mf-lines one">
      <div><span>{t("scope.helium")}</span><button className={"mf-chip " + (y.chill >= 0.98 ? "reading" : "loose")} onClick={() => pump && c.select({ kind: "module", id: pump.id })}><i style={{ ["--p" as string]: Math.min(1, He.need > 0 ? He.have / He.need : 1) }} />{t("scope.helium_v", { have: Math.floor(He.have + 0.05), need: Math.ceil(He.need - 0.05) })}</button></div>
      <p className={"mf-say" + (bad ? " bad" : "")}>{bad ?? t("scope.good")}</p>
    </div>
  );
}
