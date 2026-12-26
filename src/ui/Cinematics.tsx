import { useEffect, useMemo, useRef, useState } from "react";
import { bakeTube } from "../render/art";
import { t, getLang } from "../i18n";
import { fmtCash, fmtDuration, fmtFlops } from "../sim/format";
import { useClient } from "./hooks";
import type { GameClient } from "../app/client";
import { audio } from "../audio/audio";

/** Full-screen canvas animation loop helper. */
function useCanvasLoop(draw: (g: CanvasRenderingContext2D, w: number, h: number, time: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(g, w, h, (performance.now() - t0) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

/** Kilby's circuit: a bar of germanium on a glass slide, five contacts and wires that hang in the air. */
function drawChip(g: CanvasRenderingContext2D, tt: number) {
  g.strokeStyle = "rgba(232,251,255,0.4)"; g.strokeRect(-118, -46, 236, 92);
  g.strokeStyle = "#e8fbff"; g.fillStyle = "rgba(79,216,255,0.12)"; g.beginPath(); g.rect(-72, -9, 144, 18); g.fill(); g.stroke();
  const pads = [-62, -30, 2, 32, 62];
  for (const x of pads) { g.fillStyle = "#ffd27a"; g.fillRect(x - 5, -5, 10, 10); }
  g.strokeStyle = "#ffd27a"; g.shadowColor = "#ffb000"; g.lineWidth = 1.4;
  const wire = (a: number, b: number, h: number) => { g.beginPath(); g.moveTo(a, 0); g.bezierCurveTo(a, h, b, h, b, 0); g.stroke(); };
  wire(pads[0], pads[2], -34); wire(pads[1], pads[3], 32); wire(pads[2], pads[4], -30);
  for (const [i, y] of [[0, 46], [2, 46], [4, -46]] as const) { g.beginPath(); g.moveTo(pads[i], 0); g.lineTo(pads[i] + (y > 0 ? -8 : 10), y * 1.5); g.stroke(); }
  // the first oscillation, as it stood on the screen that day
  g.strokeStyle = "#7dffd0"; g.shadowColor = "#7dffd0"; g.beginPath();
  const far = Math.min(1, Math.max(0, (tt - 3) / 1.6)); for (let x = -118; x <= -118 + 236 * far; x += 3) { const y = 66 + Math.sin(x * 0.16 - tt * 5) * 8; if (x === -118) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
}

export function Reveal() {
  const c = useClient();
  const s = c.state, chip = s.campaign.era === "transistor", rev = chip ? "rev2." : "rev.";
  const lang = getLang();
  const parts = useRef<{ x: number; y: number; vx: number; vy: number; hue: number }[]>([]);
  const ref = useCanvasLoop((g, w, h, tt) => {
    if (!parts.current.length) for (let i = 0; i < 380; i++) parts.current.push({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, hue: Math.random() });
    g.fillStyle = "rgba(0,0,0,0.18)";
    g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.2;
    const phase = Math.min(1, tt / 3.2); // gather
    const shift = Math.min(1, Math.max(0, (tt - 2.6) / 1.6)); // amber -> cyan
    for (const p of parts.current) {
      const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) + 1;
      if (tt < 3.2) { p.vx += (dx / d) * 0.25 * phase; p.vy += (dy / d) * 0.25 * phase; }
      else { p.vx += (-dy / d) * 0.12 + (dx / d) * 0.02; p.vy += (dx / d) * 0.12 + (dy / d) * 0.02; }
      p.vx *= 0.96; p.vy *= 0.96;
      p.x += p.vx; p.y += p.vy;
      const r = Math.round(255 * (1 - shift) + 79 * shift), gg = Math.round(150 * (1 - shift) + 216 * shift), b = Math.round(40 * (1 - shift) + 255 * shift);
      g.fillStyle = `rgba(${r},${gg},${b},${0.55 + 0.4 * p.hue})`;
      g.fillRect(p.x, p.y, 1.6, 1.6);
    }
    if (tt > 2.4) {
      const k = Math.min(1, (tt - 2.4) / 1.2);
      // flash + rings
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, 160 * k);
      grd.addColorStop(0, `rgba(220,250,255,${0.5 * k})`); grd.addColorStop(1, "rgba(79,216,255,0)");
      g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, 160 * k, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 4; i++) {
        const rr = ((tt * 60 + i * 70) % 280);
        g.strokeStyle = `rgba(79,216,255,${0.35 * (1 - rr / 280)})`; g.lineWidth = 1.5;
        g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke();
      }
      g.save(); g.translate(cx, cy); g.globalAlpha = k;
      g.strokeStyle = "#e8fbff"; g.lineWidth = 1.6; g.shadowColor = "#4fd8ff"; g.shadowBlur = 14;
      if (chip) { const z = Math.min(1, h / 900); g.scale(z, z); g.translate(0, -14); drawChip(g, tt); g.restore(); return; }
      // point-contact transistor wireframe
      g.strokeRect(-46, 18, 92, 22); // germanium base
      g.beginPath(); g.moveTo(-34, -48); g.lineTo(0, 16); g.lineTo(34, -48); g.closePath(); g.stroke(); // plastic wedge
      g.beginPath(); g.moveTo(-3, 16); g.lineTo(-3, 18); g.moveTo(3, 16); g.lineTo(3, 18); g.stroke();
      g.beginPath(); g.moveTo(-20, -20); g.lineTo(-60, -44); g.moveTo(20, -20); g.lineTo(60, -44); g.moveTo(0, 40); g.lineTo(0, 64); g.stroke();
      g.restore();
    }
  });
  const close = (museum: boolean) => { c.ui.revealOpen = false; if (museum) c.ui.workspace = "museum"; c.notify(); };
  const ex = s.museum[s.museum.length - 1];
  return (
    <div className="reveal">
      <canvas ref={ref} />
      <div className="content" style={{ marginTop: "26vh" }}>
        <div className="kick">{t(rev + "kicker")}</div>
        <div className="date">{t(rev + "date")}</div>
        <h1>{t(rev + "title")}</h1>
        <p className="l1">{t(rev + "line1")}</p>
        <p className="l2">{t(rev + "line2")}</p>
        <p className="l3">{t(rev + "line3")}</p>
        {ex && (
          <div className="stats">
            <div>{t("museum.peak")}<b>{fmtFlops(ex.useful)}</b></div>
            <div>{t("museum.earned")}<b>{fmtCash(ex.totalEarned, lang)}</b></div>
            <div>{t("museum.tasks")}<b>{ex.tasksCompleted}</b></div>
            <div>{t("museum.session")}<b>{fmtDuration(ex.sessionSec)}</b></div>
          </div>
        )}
        <div className="acts">
          {chip
            ? <><button className="btn cyan" onClick={() => close(true)}>{t("rev.cta")}</button><button className="btn ghost" onClick={() => close(false)}>{t("rev.continue")}</button></>
            : <><button className="btn cyan" onClick={() => c.nextEra()}>{t("rev.next_era")}</button><button className="btn ghost" onClick={() => close(true)}>{t("rev.cta")}</button></>}
        </div>
        <div className="thanks">{t(rev + "thanks")}</div>
      </div>
    </div>
  );
}

export function TitleScreen({ client, onStart }: { client: GameClient; onStart: () => void }) {
  const [name, setName] = useState(client.state.companyName);
  const [lang, setLangState] = useState(client.settings.lang);
  const hasSave = client.hasAnySave();
  const tubes = useMemo(bakeTube, []);
  const ref = useCanvasLoop((g, w, h, tt) => {
    g.fillStyle = "#050403"; g.fillRect(0, 0, w, h);
    // racks of tubes receding into the dark; a warm-up wave sweeps across them
    const rows = 5, wave = (tt * 0.22) % 1.6;
    for (let r = 0; r < rows; r++) {
      const depth = (r + 1) / rows, size = 34 + depth * depth * 118, gap = size * 0.98;
      const base = h * 0.6 + Math.pow(depth, 1.7) * h * 0.44, off = r % 2 ? gap / 2 : 0;
      for (let x = -gap + off, i = 0; x < w + gap; x += gap, i++) {
        const near = Math.exp(-Math.pow((x / w - wave + 0.3) * 4.5, 2));
        const heat = Math.min(1, tt * 0.5 - (rows - r) * 0.12) * (0.66 + 0.16 * Math.sin(tt * (1.4 + (i % 4) * 0.4) + i * 2.1 + r) + near * 0.5);
        const s = (size * 2.2) / 220, dw = 160 * s, dh = 220 * s, y = base - dh * 0.74;
        g.globalAlpha = 0.3 + depth * 0.7; g.drawImage(tubes.dark, x - dw / 2, y, dw, dh);
        if (heat > 0.02) { g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.min(1, heat) * (0.45 + depth * 0.55); g.drawImage(tubes.lit, x - dw / 2, y, dw, dh); if (near > 0.15) { g.globalAlpha = near * 0.8; g.drawImage(tubes.lit, x - dw / 2, y, dw, dh); } g.globalCompositeOperation = "source-over"; }
      }
      g.globalAlpha = 1;
      const haze = g.createLinearGradient(0, base - size, 0, base + size); haze.addColorStop(0, "rgba(5,4,3,0)"); haze.addColorStop(1, `rgba(5,4,3,${0.5 * (1 - depth)})`); g.fillStyle = haze; g.fillRect(0, base - size, w, size * 2);
    }
    // oscilloscope trace
    g.strokeStyle = "rgba(255,176,0,0.55)"; g.lineWidth = 1.5; g.shadowColor = "#ffb000"; g.shadowBlur = 10;
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const yy = h * 0.2 + Math.sin(x * 0.012 + tt * 2) * 14 * Math.sin(tt * 0.5) + Math.sin(x * 0.05 + tt * 7) * 3;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke(); g.shadowBlur = 0;
    // vignette
    const v = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.9);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.8)");
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  });
  const start = (from: "new" | "1949" | "save") => {
    audio.init();
    audio.setVolumes(client.settings.volumes);
    audio.startMusic();
    audio.play("apply");
    const company = name.trim().slice(0, 40) || client.state.companyName;
    if (from !== "save") {
      if (from === "1949") client.newSolidGame(company); else { client.newGame(); client.state.companyName = company; }
      onStart();
    } else {
      void client.continueLatest().then(() => { client.paused = false; onStart(); });
    }
  };
  void lang;
  return (
    <div className="title">
      <canvas ref={ref} />
      <div className="langs">
        <div className="seg">{(["ro", "en"] as const).map((l) => <button key={l} className={client.settings.lang === l ? "on" : ""} onClick={() => { client.updateSettings({ lang: l }); setLangState(l); }}>{l.toUpperCase()}</button>)}</div>
      </div>
      <div className="box">
        <h1>OVERCLOCK</h1>
        <div className="tag">{t("app.subtitle")}</div>
        <div className="company">
          <label>{t("title.company")}</label>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        </div>
        <div className="menu">
          <button className="btn primary" onClick={() => start("new")}>{t("settings.new_game")}</button>
          {hasSave && <button className="btn" onClick={() => start("save")}>{t("common.continue")}</button>}
          <button className="btn ghost later" title={t("title.start_1949_hint")} onClick={() => start("1949")}>{t("title.start_1949")}</button>
        </div>
      </div>
      <div className="foot">{t("title.foot")}</div>
    </div>
  );
}
