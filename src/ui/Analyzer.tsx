import { useEffect, useRef } from "react";
import { getLang, taskName, t } from "../i18n";
import { fmtBytes } from "../sim/format";
import type { ClusterInfo, OcProfile } from "../sim/types";
import { useClient } from "./hooks";

const PROFILES: OcProfile[] = ["eco", "balanced", "boost", "manual"];
const CAP: Record<OcProfile, string> = { eco: "#7ee0a4", balanced: "#f0e2b4", boost: "#ff8a5c", manual: "#c3a8ff" };
const LAMP = "#7dffa0";

/** A logic analyzer clipped to the memory bus: narrow pulses are answers from the cache, wide ones are the processor waiting. */
export function Analyzer({ cl, active, locked, onPick }: { cl: ClusterInfo; active: OcProfile; locked: boolean; onPick: (p: OcProfile) => void }) {
  const c = useClient(), ref = useRef<HTMLCanvasElement>(null);
  const k = c.state.cache[cl.id], live = useRef({ hit: 0, wait: 0, on: false, still: false });
  live.current = { hit: k?.hit ?? 0, wait: k?.wait ?? 0, on: !!k?.program, still: c.paused || !!c.hold };
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext("2d")!, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 290, H = 118, L = 40, R = W - 8;
    cv.width = W * dpr; cv.height = H * dpr;
    // each access is a pulse; its kind and length are fixed when it enters on the right
    let pulses: { x: number; w: number; hit: boolean }[] = [], raf = 0, last = performance.now(), seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const s = live.current, move = s.still ? 0 : dt * 46;
      for (const p of pulses) p.x -= move;
      pulses = pulses.filter((p) => p.x + p.w > L - 2);
      if (s.on) for (;;) {
        const end = pulses.length ? pulses[pulses.length - 1].x + pulses[pulses.length - 1].w : L;
        if (end > R + 40) break;
        const hit = rnd() < s.hit;
        pulses.push({ x: end, w: hit ? 9 : 10 + Math.min(34, 46 * s.wait) * (0.75 + rnd() * 0.5), hit });
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = "#04100a"; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(110,240,150,0.10)"; g.lineWidth = 1; g.beginPath(); for (let x = L; x <= R; x += 24) { g.moveTo(x + 0.5, 6); g.lineTo(x + 0.5, H - 6); } for (const y of [41, 77]) { g.moveTo(L, y + 0.5); g.lineTo(R, y + 0.5); } g.stroke();
      g.save(); g.beginPath(); g.rect(L, 0, R - L, H); g.clip();
      const line = (y: number, h: number, color: string, wave: (p: { x: number; w: number; hit: boolean }) => [number, number][]) => {
        g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = 5; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, y);
        for (const p of pulses) { let up = false; for (const [a, b] of wave(p)) { g.lineTo(p.x + a, up ? y - h : y); g.lineTo(p.x + a, y - h); g.lineTo(p.x + b, y - h); g.lineTo(p.x + b, y); up = false; } }
        g.lineTo(pulses.length ? pulses[pulses.length - 1].x + pulses[pulses.length - 1].w : R, y); if (!pulses.length) g.lineTo(R, y); g.stroke(); g.shadowBlur = 0;
      };
      for (const p of pulses) if (!p.hit) { g.fillStyle = "rgba(255,110,80,0.14)"; g.fillRect(p.x + 6, 80, p.w - 7, 30); }
      line(34, 20, "#58c97c", (p) => [[2, 6]]);
      line(70, 20, LAMP, (p) => (p.hit ? [[2, 7]] : []));
      line(108, 22, "#ff7a5a", (p) => (p.hit ? [] : [[7, p.w - 1]]));
      g.restore();
      g.font = "600 10px 'IBM Plex Mono', monospace"; g.textAlign = "left"; g.textBaseline = "middle";
      for (const [label, y, col] of [["ASK", 25, "#58c97c"], ["HIT", 61, LAMP], ["WAIT", 97, "#ff7a5a"]] as const) { g.fillStyle = col; g.fillText(label, 8, y); }
      if (!s.on && !pulses.length) { g.fillStyle = "rgba(125,255,160,0.55)"; g.textAlign = "center"; g.fillText(t("cache.idle"), (L + R) / 2, 61); }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  const lim = c.game.era.heat, hot = cl.maxTempC, tone = hot >= lim.critical ? "bad" : hot >= lim.warning ? "warn" : "";
  const cached = cl.cores.some((x) => x.cache > 0);
  return (
    <div className={"la" + (locked ? " locked" : "")} role="radiogroup" aria-label={t("insp.overclock")}>
      <div className="la-top"><b>LA-16</b><span>{k?.program ? (k.program === "bench" ? t("ops.benchmarks") : taskName(c.state.tasks.instances.find((x) => x.id === k.program)?.defId ?? "")) : "—"}</span><i className={k?.program ? "on" : ""} /></div>
      <canvas ref={ref} data-tut="cache-trace" />
      <div className="la-read">
        <div data-tut="cache-hit"><span>{t("cache.hit")}</span><b>{cached ? Math.round((k?.hit ?? 0) * 100) + "%" : "—"}</b></div>
        <div className={(k?.wait ?? 0) > 0.35 ? "bad" : ""}><span>{t("cache.wait")}</span><b>{Math.round((k?.wait ?? 0) * 100)}%</b></div>
        <div className={tone}><span>{t("desk.heat")}</span><b>{hot.toFixed(0)}°C</b></div>
      </div>
      <div className="la-keys">
        {PROFILES.map((p) => <button key={p} role="radio" aria-checked={active === p} data-tut={"oc-" + p} disabled={locked} className={active === p ? "on" : ""} style={{ ["--k" as string]: CAP[p] }} onClick={() => onPick(p)}>{t("insp.oc." + p)}</button>)}
      </div>
    </div>
  );
}

/** What sits in each fast socket, and whose turn it is on the processor. */
export function Sockets({ cl }: { cl: ClusterInfo }) {
  const c = useClient(), topo = c.game.topology(), mods = c.state.facility.live.modules, k = c.state.cache[cl.id];
  const boards = cl.computeIds.filter((id) => mods[id]), loose = topo.loose.filter((id) => topo.clusterOf[id] === cl.id), lang = getLang();
  const jobs = c.game.activeTasks().filter((x) => x.clusterId === cl.id && x.status === "active");
  const say = !k?.program ? "" : jobs.length > 1 ? t("cache.shared", { n: jobs.length }) : cl.cores.some((x) => x.cache) ? t("cache.alone") : t("cache.none");
  void lang;
  return (
    <div className="mf-lines one">
      {boards.map((id, i) => {
        const plug = topo.sockets[id], def = plug ? mods[plug]?.defId : null;
        return (
          <div key={id}><span>{t("cache.socket", { n: i + 1 })}</span>
            <button className={"mf-chip " + (def ? "reading" : "loose")} onClick={() => c.select({ kind: "module", id: plug ?? id })}><i style={{ ["--p" as string]: def === "sram-cache" ? k?.warm ?? 0 : 1 }} />{def ? t("mod." + def) + (def === "sram-cache" ? " " + fmtBytes(cl.cores[i]?.cache ?? 0) : "") : t("cache.empty")}</button>
          </div>
        );
      })}
      {loose.map((id) => <div key={id}><span>—</span><button className="mf-chip loose" onClick={() => c.select({ kind: "module", id })}><i style={{ ["--p" as string]: 1 }} />{t("mod." + mods[id].defId)}: {t("cache.loose")}</button></div>)}
      {say && <p className={"mf-say" + (jobs.length > 1 && !c.game.hasFeature("tagged-cache") ? " bad" : "")}>{say}</p>}
    </div>
  );
}
