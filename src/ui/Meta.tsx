import { useEffect, useRef, useState } from "react";
import { t, tOf, getLang } from "../i18n";
import { ACHIEVEMENTS, eraById, MODULE_MAP } from "../sim/content";
import { fmtCash, fmtDuration, fmtFlops, fmtTemp, fmtW } from "../sim/format";
import { footprint, moduleTiles } from "../sim/layout";
import { modulePicture } from "../render/art";
import { PAD, TILE } from "../render/paint";
import { EDGE, WALL } from "../render/room";
import { ROOMS } from "../render/rooms";
import type { Layout } from "../sim/types";
import { slotMeta, AUTOSAVE_SLOTS } from "../app/save";
import { useClient } from "./hooks";
import { I } from "./icons";

const VERSION = "0.3";
const halls: Record<string, HTMLCanvasElement> = {};
const roomPicture = (era: string, w: number, h: number) => (halls[era] ??= ROOMS[era].bake(w, h, TILE));

/** A photograph of the hall, framed on the machine. */
export function drawExhibit(g: CanvasRenderingContext2D, layout: Layout, era: string, W: number, H: number, w = 24, h = 16) {
  const mods = Object.values(layout.modules);
  let x0 = w * 0.3, y0 = h * 0.3, x1 = w * 0.7, y1 = h * 0.7;
  if (mods.length) { x0 = y0 = Infinity; x1 = y1 = -Infinity; for (const q of mods.flatMap((k) => moduleTiles(k))) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + 1); y1 = Math.max(y1, q.y + 1); } }
  const k = Math.min(W / ((x1 - x0 + 2.4) * TILE), H / ((y1 - y0 + 2.4) * TILE), 1.9);
  g.fillStyle = "#0a0806"; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.translate((-(x0 + x1) / 2) * TILE, (-(y0 + y1) / 2) * TILE);
  g.drawImage(roomPicture(era, w, h), -EDGE, -WALL, w * TILE + EDGE * 2, h * TILE + WALL + EDGE);
  for (const r of layout.routes) {
    g.lineJoin = "round"; g.lineCap = "round";
    for (const [lw, col] of [[7, "rgba(0,0,0,0.55)"], [3.6, r.kind === "power" ? "#e0702a" : "#35b4d8"]] as const) { g.lineWidth = lw; g.strokeStyle = col; g.beginPath(); const o = r.kind === "power" ? -4.5 : 4.5; r.path.forEach((p, i) => { const X = (p.x + 0.5) * TILE + o, Y = (p.y + 0.5) * TILE + o; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke(); }
  }
  for (const md of mods) {
    const def = MODULE_MAP[md.defId], mw = def.w * TILE, mh = def.h * TILE, f = footprint(def, md.rot);
    g.save(); g.translate((md.x + f.w / 2) * TILE, (md.y + f.h / 2) * TILE); g.rotate((md.rot * Math.PI) / 180);
    g.drawImage(modulePicture(md.defId), -mw / 2 - PAD, -mh / 2 - PAD, mw + PAD * 2, mh + PAD * 2);
    g.restore();
  }
  g.restore();
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.7)"); g.fillStyle = v; g.fillRect(0, 0, W, H);
}

export function LayoutCanvas({ layout, era, w = 24, h = 16, height = 300 }: { layout: Layout; era: string; w?: number; h?: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.clientWidth * dpr; cv.height = height * dpr;
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawExhibit(g, layout, era, cv.clientWidth, height, w, h);
  }, [layout, era, w, h, height]);
  return <canvas ref={ref} style={{ height, width: "100%" }} />;
}

export function Museum() {
  const c = useClient();
  const s = c.state;
  const lang = getLang();
  const ex = s.museum;
  return (
    <div className="workspace">
      <div className="ws-head"><div><div className="kick">{t("rail.museum")}</div><h1>{t("museum.title")}</h1></div></div>
      {ex.length === 0 && (
        <>
          <div className="empty" style={{ textAlign: "left", padding: "0 0 14px" }}>{t("museum.empty")}</div>
          <div className="exhibit" style={{ opacity: 0.55 }}>
            <LayoutCanvas layout={s.facility.live} era={s.campaign.era} />
            <div className="plaque"><div className="yr">{s.campaign.year} · WORK IN PROGRESS</div><h2>{s.companyName}</h2><div>{t("museum.architecture")}</div></div>
          </div>
        </>
      )}
      {ex.map((m, i) => (
        <div key={i} className="exhibit" style={{ marginBottom: 16 }}>
          <div>
            <LayoutCanvas layout={m.layout} era={m.era} height={340} />
          </div>
          <div className="plaque">
            <div className="yr">{t("museum.exhibit")} {String(i + 1).padStart(3, "0")} · {m.year}</div>
            <h2>{m.name}</h2>
            <div style={{ marginBottom: 10 }}>{tOf(m.era, "museum.architecture")}</div>
            <div className="kv">
              <span className="k">{t("museum.peak")}</span><span className="v" style={{ color: "var(--cyan)" }}>{fmtFlops(m.useful, 2, eraById(m.era).unit ?? "FLOPS")}</span>
              <span className="k">{t("museum.power")}</span><span className="v">{fmtW(m.avgPowerW)} / {fmtW(m.peakPowerW)}</span>
              <span className="k">{t("museum.temp")}</span><span className="v">{fmtTemp(m.avgTempC)} / {fmtTemp(m.maxTempC)}</span>
              <span className="k">{t("museum.spent")}</span><span className="v">{fmtCash(m.totalSpent, lang)}</span>
              <span className="k">{t("museum.earned")}</span><span className="v" style={{ color: "var(--green)" }}>{fmtCash(m.totalEarned, lang)}</span>
              <span className="k">{t("museum.tasks")}</span><span className="v">{m.tasksCompleted}</span>
              <span className="k">{t("museum.session")}</span><span className="v">{fmtDuration(m.sessionSec)}</span>
              <span className="k">{t("museum.research")}</span><span className="v">{m.research.length}/{eraById(m.era).research.length}</span>
              {m.benchmarks.map((b) => <span key={b.runId} style={{ display: "contents" }}><span className="k">{t("bench." + b.benchmarkId)}</span><span className="v" style={{ color: b.passed ? "var(--green)" : "var(--red)" }}>{fmtFlops(b.avgFlops, 2, eraById(m.era).unit ?? "FLOPS")} · {b.profile}</span></span>)}
            </div>
            <div style={{ marginTop: 14, padding: 12, border: "1px solid var(--line)", borderRadius: 6, background: "rgba(0,0,0,0.25)" }}>
              <div style={{ fontFamily: "var(--display)", letterSpacing: "0.2em", fontSize: 10, color: "var(--brass)" }}>{t("museum.history").toUpperCase()}</div>
              <div style={{ marginTop: 4 }}>{tOf(m.era, "museum.history_text")}</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Achievements() {
  const c = useClient();
  const un = c.state.achievements.unlocked;
  return (
    <div className="workspace">
      <div className="ws-head"><div><div className="kick">{Object.keys(un).length}/{ACHIEVEMENTS.length}</div><h1>{t("ach.title")}</h1></div></div>
      <div className="awards">
        {ACHIEVEMENTS.map((id) => (
          <div key={id} className={"award" + (un[id] ? "" : " locked")}>
            <div className="medal">{un[id] ? <I.star /> : <I.lock size={16} />}</div>
            <div>
              <div className="nm">{t("achn." + id)}</div>
              <div className="ds">{t("achd." + id)}</div>
              {un[id] ? <div className="ds" style={{ color: "var(--amber-soft)" }}>{fmtDuration(un[id] / 10)}</div> : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return <div className={"toggle" + (on ? " on" : "")} onClick={onClick}><i /></div>;
}

export function Settings() {
  const c = useClient();
  const st = c.settings;
  const s = c.state;
  const [msg, setMsg] = useState<string>("");
  const [confirmNew, setConfirmNew] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const vols = ["master", "music", "ui", "machinery", "alerts"] as const;
  const slots = ["manual", ...AUTOSAVE_SLOTS];
  const download = (name: string, text: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div className="workspace">
      <div className="ws-head"><div><div className="kick">OVERCLOCK {VERSION}</div><h1>{t("settings.title")}</h1></div></div>
      <div className="settings">
        <div className="setgroup">
          <h3>{t("settings.language")} · {t("settings.guidance")}</h3>
          <div className="setrow"><span className="k">{t("settings.language")}</span>
            <div className="seg">{(["ro", "en"] as const).map((l) => <button key={l} className={st.lang === l ? "on" : ""} onClick={() => c.updateSettings({ lang: l })}>{l === "ro" ? "Română" : "English"}</button>)}</div>
          </div>
          <div className="setrow"><span className="k">{t("settings.guidance")}</span>
            <div className="seg">{(["simple", "engineering", "off"] as const).map((g) => <button key={g} className={s.tutorial.mode === g ? "on" : ""} onClick={() => { c.game.setGuidance(g); c.notify(); }}>{t("settings.guidance." + g)}</button>)}</div>
          </div>
          <div className="sethint">{(["simple", "engineering", "off"] as const).map((g) => <span key={g} className={s.tutorial.mode === g ? "on" : ""}>{t("settings.guidance_hint." + g)}</span>)}</div>
          <div className="setrow"><span className="k">{t("settings.effects")}</span><Toggle on={st.reducedEffects} onClick={() => c.updateSettings({ reducedEffects: !st.reducedEffects })} /></div>
          <div style={{ fontSize: 10.5, color: "var(--faint)" }}>{t("settings.effects_hint")}</div>
          {!s.tutorial.done && <button className="btn sm" onClick={() => { c.game.skipTutorial(); c.handleEvents(); c.notify(); }}>{t("settings.skip_tutorial")}</button>}
        </div>
        <div className="setgroup">
          <h3>{t("settings.audio")}</h3>
          {vols.map((v) => (
            <div key={v} className="setrow"><span className="k">{t("settings.vol." + v)}</span>
              <input className="slider" type="range" min={0} max={1} step={0.05} value={st.volumes[v]} onChange={(e) => c.updateSettings({ volumes: { ...st.volumes, [v]: Number(e.target.value) } })} />
              <span style={{ width: 34, textAlign: "right", color: "var(--dim)" }}>{Math.round(st.volumes[v] * 100)}</span>
            </div>
          ))}
        </div>
        <div className="setgroup">
          <h3>{t("settings.saves")}</h3>
          {slots.map((sl) => {
            const m = slotMeta(sl);
            return (
              <div key={sl} className="slotrow">
                <span className="nm">{sl === "manual" ? t("settings.manual") : t("settings.autosave") + " " + sl.slice(-1)}</span>
                <span className="dt">{m ? `${m.year} · ${fmtDuration(m.tick / 10)} · ${new Date(m.savedAtIso).toLocaleTimeString()}` : t("settings.empty_slot")}</span>
                <button className="btn sm" disabled={!m} onClick={async () => { const e = await c.loadSlot(sl); setMsg(e ? t("settings.import_error", { e }) : ""); }}>{t("settings.load")}</button>
              </div>
            );
          })}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn sm primary" onClick={async () => { await c.save("manual"); setMsg(t("settings.saved")); c.notify(); }}>{t("settings.save_now")}</button>
            <button className="btn sm" onClick={async () => download(`overclock-${s.campaign.year}-${s.tick}.json`, await c.exportSave())}>{t("settings.export")}</button>
            <button className="btn sm" onClick={() => fileRef.current?.click()}>{t("settings.import")}</button>
            <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 8 * 1024 * 1024) { setMsg(t("settings.import_error", { e: "file too large" })); return; }
              const err = await c.loadRaw(await f.text());
              setMsg(err ? t("settings.import_error", { e: err }) : "");
              e.target.value = "";
            }} />
            <button className="btn sm" onClick={() => download("overclock-playtest-report.json", c.playtestReport())}>{t("settings.report")}</button>
          </div>
          {msg && <div className="alert" style={{ marginTop: 4 }}>{msg}</div>}
          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            {!confirmNew ? <button className="btn sm danger" onClick={() => setConfirmNew(true)}>{t("settings.new_game")}</button> : (
              <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 11 }}>{t("settings.new_game_confirm")}
                <button className="btn sm danger" onClick={() => { c.newGame(); setConfirmNew(false); }}>{t("common.confirm")}</button>
                <button className="btn sm ghost" onClick={() => setConfirmNew(false)}>{t("common.cancel")}</button>
              </div>
            )}
          </div>
        </div>
        <div className="setgroup">
          <h3>{t("settings.shortcuts")}</h3>
          <div style={{ fontSize: 11.5, lineHeight: 1.9, color: "var(--dim)" }}>{t("settings.shortcuts_text")}</div>
        </div>
      </div>
    </div>
  );
}
