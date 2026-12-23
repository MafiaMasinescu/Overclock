import { getLang, t } from "../i18n";
import { readerState } from "../sim/feed";
import { fmtBytes, fmtNum } from "../sim/format";
import { READERS_PER_CHANNEL } from "../sim/layout";
import type { ClusterInfo, ModuleDef, OcProfile } from "../sim/types";
import { useClient } from "./hooks";

const PROFILES: OcProfile[] = ["eco", "balanced", "boost", "manual"];
const LIT: Record<OcProfile, string> = { eco: "#6fe0a0", balanced: "#ffe2a0", boost: "#ff7a50", manual: "#c0a0ff" };
const COLUMNS = [["read", "#7dffb4", "#143a28"], ["compute", "#ffe9b0", "#3d3418"], ["wait", "#ff5c48", "#3f1712"]] as const;
const LAMPS = 9;

/** The mainframe's operator panel: what the processor does with its time, how much data is waiting, and four speed keys. */
export function Console({ cl, active, locked, onPick }: { cl: ClusterInfo; active: OcProfile; locked: boolean; onPick: (p: OcProfile) => void }) {
  const c = useClient(), lang = getLang();
  const f = c.state.feed.clusters[cl.id], lim = c.game.era.heat, still = c.paused || !!c.hold;
  const v = [f?.reading ?? 0, f?.computing ?? 0, f?.waiting ?? 0], store = f && f.cap > 0 ? f.level / f.cap : 0;
  const lo = 20, hi = lim.shutdown + 6, Y = (temp: number) => 88 - Math.max(0, Math.min(1, (temp - lo) / (hi - lo))) * 72, hot = cl.maxTempC;
  const hotCol = hot >= lim.critical ? "#ff6a5a" : hot >= lim.warning ? "#ffb060" : "#d8f2ff";
  const chars = 38, full = Math.round(store * chars);
  return (
    <svg className={"mfc" + (locked ? " locked" : "")} viewBox="0 0 280 196" role="radiogroup" aria-label={t("insp.overclock")}>
      <defs>
        <linearGradient id="mf-plate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#eef3f4" /><stop offset=".3" stopColor="#b4c0c4" /><stop offset=".6" stopColor="#8b989d" /><stop offset="1" stopColor="#c8d2d5" /></linearGradient>
        <linearGradient id="mf-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a1114" /><stop offset="1" stopColor="#131d21" /></linearGradient>
        <linearGradient id="mf-key" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity=".55" /><stop offset=".25" stopColor="#ffffff" stopOpacity=".08" /><stop offset="1" stopColor="#000000" stopOpacity=".28" /></linearGradient>
        <filter id="mf-glow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="3.2" /></filter>
      </defs>
      <rect x="1" y="1" width="278" height="194" rx="7" fill="url(#mf-plate)" stroke="#2a353a" />
      {[[8, 8], [272, 8], [8, 188], [272, 188]].map(([x, y]) => <g key={x + "," + y}><circle cx={x} cy={y} r="3" fill="#7a878c" stroke="#4c585d" strokeWidth=".6" /><path d={`M${x - 2},${y - 1} L${x + 2},${y + 1}`} stroke="#39444a" strokeWidth=".9" /></g>)}
      <rect x="14" y="10" width="252" height="102" rx="4" fill="url(#mf-glass)" stroke="#3c484d" strokeWidth="1.4" />
      {COLUMNS.map(([id, on, off], k) => {
        const x = 46 + k * 58, lit = v[k] * LAMPS;
        return (
          <g key={id} data-tut={"feed-" + id}>
            <path d={`M${x - 26},13 h52 v96 h-52 z`} fill="transparent" />
            {Array.from({ length: LAMPS }, (_, i) => {
              const p = Math.max(0, Math.min(1, lit - i)), y = 80 - i * 7.6;
              return <g key={i}><circle cx={x} cy={y} r="3.1" fill={off} stroke="#26343a" strokeWidth=".6" />{p > 0.04 && <><circle cx={x} cy={y} r="4.6" fill={on} opacity={p * 0.55} filter="url(#mf-glow)" /><circle cx={x} cy={y} r="2.9" fill={on} opacity={0.25 + p * 0.75} /></>}</g>;
            })}
            <text x={x} y="95" textAnchor="middle" className="mf-label" fill={k === 2 && v[2] > 0.1 ? on : "#a9bcc3"}>{t("feed." + id)}</text>
            <text x={x} y="106.5" textAnchor="middle" className="mf-read" fill={on}>{Math.round(v[k] * 100)}%</text>
          </g>
        );
      })}
      <g>
        <rect x="212" y="15" width="10" height="74" rx="5" fill="#0a1013" stroke="#2c3a40" />
        {([[lo, lim.normal, "#4aa6c8"], [lim.normal, lim.warning, "#e8c05a"], [lim.warning, lim.critical, "#f08a3c"], [lim.critical, hi, "#e0402e"]] as const).map(([a, b, col]) => <rect key={col} x="225" y={Y(b)} width="3" height={Y(a) - Y(b)} fill={col} />)}
        <rect x="214" y={Y(hot)} width="6" height={Math.max(0, 88 - Y(hot))} rx="3" fill={hotCol} className="mf-merc" />
        {[lim.normal, lim.warning, lim.critical].map((n) => <text key={n} x="231" y={Y(n) + 2.6} className="mf-tick">{n}</text>)}
        <text x="233" y="95" textAnchor="middle" className="mf-label" fill="#a9bcc3">{t("feed.heat")}</text>
        <text x="233" y="106.5" textAnchor="middle" className="mf-read" fill={hotCol}>{hot.toFixed(0)}°C</text>
      </g>
      <text x="15" y="123.5" className="mf-plate">{t("feed.store")}</text>
      <text x="265" y="123.5" textAnchor="end" className="mf-plate">{f ? `${fmtNum(f.level, 0, lang)} / ${fmtNum(f.cap, 0, lang)}` : "—"}</text>
      <rect x="14" y="127" width="252" height="17" rx="2.5" fill="#0c1316" stroke="#3c484d" />
      {Array.from({ length: chars }, (_, i) => <g key={i} opacity={i < full ? 1 : 0.13}>{[0, 1, 2, 3].map((b) => ((i * 7 + b * 5 + ((i * b) % 3)) % 3 ? <rect key={b} x={17.4 + i * 6.52} y={129.6 + b * 3.2} width="4.2" height="2" rx=".6" fill={store < 0.12 ? "#ff8a70" : "#8fe6ff"} /> : null))}</g>)}
      {PROFILES.map((p, i) => {
        const x = 14 + i * 64, on = active === p;
        return (
          <g key={p} className={"mf-k" + (on ? " on" : "")} data-tut={"oc-" + p} role="radio" aria-checked={on} tabIndex={locked ? -1 : 0} onClick={() => !locked && onPick(p)} onKeyDown={(e) => { if (e.key === "Enter") onPick(p); }}>
            <path d={`M${x},154 h60 v30 h-60 z`} fill={on ? LIT[p] : "#dfe6e8"} stroke="#39454a" strokeWidth="1.2" />
            <path d={`M${x + 1},155 h58 v28 h-58 z`} fill="url(#mf-key)" />
            {on && <path d={`M${x},154 h60 v30 h-60 z`} fill={LIT[p]} opacity=".5" filter="url(#mf-glow)" className={still ? "" : "mf-lit"} />}
            <text x={x + 30} y="172.5" textAnchor="middle" className="mf-keyt">{t("insp.oc." + p).toUpperCase()}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** The numbers that matter for parts that carry data. */
export function feedSpecs(m: ModuleDef): [string, string][] {
  const lang = getLang(), rate = (x: number) => t("feed.rate", { x: fmtNum(x, 0, lang) }), r = m.reader;
  if (r) return [[t("insp.reader"), rate(r.seq)], [t("insp.random"), rate(r.rnd)], [t("insp.reel"), r.runSec ? t("insp.reel_v", { r: r.runSec, w: r.rewindSec }) : t("insp.no_rewind")]];
  if (m.bufferChars) return [[t("insp.store"), fmtBytes(m.bufferChars)]];
  if (m.cacheBytes) return [[t("insp.cache"), fmtBytes(m.cacheBytes)]];
  if (m.fpu) return [[t("insp.fpu"), t("insp.fpu_v")]];
  if (m.socket) return [[t("insp.wait"), t("insp.wait_v", { n: fmtNum(m.wait, m.wait % 1 ? 1 : 0, lang) })]];
  return m.channel ? [[t("insp.serves"), String(READERS_PER_CHANNEL)]] : [];
}

/** One row per channel: which reel it is reading and which one is on its way back. */
export function Channels({ cl }: { cl: ClusterInfo }) {
  const c = useClient(), lang = getLang();
  const f = c.state.feed.clusters[cl.id], topo = c.game.topology(), list = topo.lines[cl.id] ?? [], mods = c.state.facility.live.modules;
  const loose = topo.loose.filter((id) => topo.clusterOf[id] === cl.id);
  const rate = (x: number) => t("feed.rate", { x: fmtNum(Math.round(x / 10) * 10, 0, lang) });
  if (!list.some((l) => l.readers.length)) return <p className="mf-say bad">{t("feed.none")}</p>;
  const chip = (id: string) => {
    const r = readerState(c.game, id);
    if (!r || !mods[id]) return null;
    return (
      <button key={id} className={"mf-chip " + r.now} title={t("mod." + mods[id].defId)} onClick={() => c.select({ kind: "module", id })}>
        <i style={{ ["--p" as string]: r.left }} />{t("feed." + r.now)}{r.sec > 0 && r.now !== "ready" ? " " + t("feed.sec", { n: Math.ceil(r.sec) }) : ""}
      </button>
    );
  };
  return (
    <div className="mf-lines">
      {list.map((l, i) => <div key={l.channel}><span>{t("feed.channel", { n: i + 1 })}</span>{l.readers.map(chip)}</div>)}
      {loose.length > 0 && <div><span>—</span>{loose.map(chip)}</div>}
      <p className={"mf-say" + (f && f.waiting > 0.08 ? " bad" : "")}>{!f || f.need <= 0 ? t("feed.idle") : `${t("feed.need", { x: rate(f.need) })} · ${t("feed.in", { x: rate(f.inflow) })}. ${f.waiting > 0.03 ? t("feed.short", { p: Math.round(f.waiting * 100) }) : t("feed.spare")}`}</p>
    </div>
  );
}
