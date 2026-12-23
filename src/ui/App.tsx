import { useEffect, useLayoutEffect, useState } from "react";
import type { GameClient } from "../app/client";
import type { GridView } from "../render/GridView";
import { ClientCtx, ViewCtx, useClient } from "./hooks";
import { Header } from "./Header";
import { Rail } from "./Rail";
import { CanvasHost, ViewTools, DesignPill, Flash, HeatLegend } from "./CanvasArea";
import { Dock } from "./Dock";
import { Operations } from "./Operations";
import { Research } from "./Research";
import { Museum, Achievements, Settings } from "./Meta";
import { Wiki } from "./Wiki";
import { PrologueStage } from "./Prologue";
import { Spotlight } from "./Tutorial";
import { ApplyModal, BenchResult, Toasts, TagInfo, InfoLens } from "./Modals";
import { DevPanel } from "./DevPanel";
import { Finale, Reveal, TitleScreen } from "./Cinematics";
import { EraCard } from "./EraCard";
import { moduleThumb } from "../render/art";
import { MODULE_MAP } from "../sim/content";
import { t } from "../i18n";

function Shell({ view, setView }: { view: GridView | null; setView: (v: GridView | null) => void }) {
  const c = useClient();
  const s = c.state;
  const ws = c.ui.workspace;
  const proOpen = s.prologue.phase !== "done";

  // the hall rests while something covers it, so pages open and scroll at full speed
  const hallShown = ws === "overview" && !proOpen && !c.ui.revealOpen && !c.ui.finaleOpen && !c.ui.eraOpen;
  useLayoutEffect(() => { view?.setActive(hallShown); }, [view, hallShown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement;
      if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT")) return;
      const k = e.key.toLowerCase();
      if (e.key === "`" || (e.ctrlKey && e.shiftKey && k === "d")) { c.ui.consoleOpen = !c.ui.consoleOpen; c.notify(); e.preventDefault(); return; }
      if (c.ui.revealOpen || c.ui.finaleOpen || c.ui.eraOpen) return;
      if (e.ctrlKey || e.metaKey) {
        if (k === "z" && e.shiftKey) { c.cmd(c.game.redoDesign(), "click"); e.preventDefault(); }
        else if (k === "z") { c.cmd(c.game.undoDesign(), "click"); e.preventDefault(); }
        else if (k === "y") { c.cmd(c.game.redoDesign(), "click"); e.preventDefault(); }
        else if (k === "c") {
          const ids = c.ui.areaSel.length ? c.ui.areaSel : c.ui.selection?.kind === "module" ? [c.ui.selection.id] : [];
          if (c.cmd(c.game.copySelection(ids), "click")) c.flash(t("build.copied", { n: ids.length }), true);
          e.preventDefault();
        }
        else if (k === "v" && c.game.clipboard) { c.pickBlueprint("clipboard"); e.preventDefault(); }
        return;
      }
      switch (k) {
        case " ": c.setPaused(!c.paused); e.preventDefault(); break;
        case "1": c.setSpeed(1); break;
        case "2": c.setSpeed(2); break;
        case "3": c.setSpeed(4); break;
        case "b": c.toggleDesign(); break;
        case "o": c.setWorkspace("operations"); break;
        case "r": c.setWorkspace("research"); break;
        case "m": c.setWorkspace("museum"); break;
        case "w": c.setWorkspace("wiki"); break;
        case "h": c.toggleHeatmap(); break;
        case "d": if (c.has("pulse")) c.cmd(c.game.triggerPulse()); break;
        case "q": c.rotate(-1); break;
        case "e": c.rotate(1); break;
        case "v": c.setTool("select"); break;
        case "p": if (s.design && c.has("cables")) c.setTool("power"); break;
        case "c": if (s.design && c.has("cables")) c.setTool("data"); break;
        case "x": if (s.design) c.setTool("delete"); break;
        case "i": if (c.ui.selection?.kind === "module") { c.ui.infoLens = c.ui.selection.id; c.notify(); } break;
        case "delete": case "backspace":
          if (s.design && c.ui.selection?.kind === "module") { c.cmd(c.game.removeModule(c.ui.selection.id), "remove"); c.select(null); }
          else if (s.design && c.ui.areaSel.length) { for (const id of c.ui.areaSel) c.game.removeModule(id); c.ui.areaSel = []; c.cmd({ ok: true }, "remove"); }
          break;
        case "escape":
          if (c.ui.logOpen) { c.ui.logOpen = false; c.notify(); }
          else if (c.ui.applyOpen) { c.ui.applyOpen = false; c.notify(); }
          else if (c.ui.benchView) { c.ui.benchView = null; c.notify(); }
          else if (c.ui.infoTag) { c.ui.infoTag = null; c.notify(); }
          else if (c.ui.infoLens) { c.ui.infoLens = null; c.notify(); }
          else if (c.ui.tool !== "select" || c.ui.cableFrom) c.setTool("select");
          else if (ws !== "overview") c.setWorkspace("overview");
          else if (c.ui.selection || c.ui.areaSel.length) { c.ui.areaSel = []; c.select(null); }
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [c, s, ws]);

  const cls = "app crt" + (c.settings.reducedEffects ? " reduced" : "") + (s.design && ws === "overview" ? " designing" : "") + (s.campaign.revealed || s.campaign.era !== "tube" ? " transistor" : "") + " era-" + s.campaign.era;
  return (
    <div className={cls}>
      <Header />
      <Rail />
      <main className="center">
        <div className="canvas-wrap">
          <CanvasHost key={s.campaign.era} onView={setView} />
          <PrologueStage />
          {!proOpen && <div className="wallbar">{s.design && <DesignPill />}<span className="grow" /><ViewTools view={view} /></div>}
          <HeatLegend />
          <Flash />
          {ws !== "overview" && <div className="ws-back" />}
          {ws === "operations" && <Operations />}
          {ws === "research" && <Research />}
          {ws === "wiki" && <Wiki />}
          {ws === "museum" && <Museum />}
          {ws === "achievements" && <Achievements />}
          {ws === "settings" && <Settings />}
          {ws !== "overview" && <button className="btn sm ghost ws-close" onClick={() => c.setWorkspace("overview")}>✕ {t("common.close")}</button>}
        </div>
      </main>
      <Dock />
      {(c.hold ? <div className="paused-tag hold">{t("tut.hold.tag")}</div> : c.paused && <div className="paused-tag">{t("hdr.paused")}</div>)}
      <Toasts />
      <ApplyModal />
      <BenchResult />
      <TagInfo />
      <InfoLens />
      <DevPanel />
      {!proOpen && <Spotlight />}
      {c.ui.revealOpen && <Reveal />}
      {c.ui.finaleOpen && <Finale />}
      {c.ui.eraOpen && <EraCard />}
    </div>
  );
}

export function App({ client }: { client: GameClient }) {
  const [view, setView] = useState<GridView | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [started, setStarted] = useState(false);
  useEffect(() => {
    // artwork uses the display font for its engraved plates
    void document.fonts.ready.then(() => setThumbs(Object.fromEntries(Object.keys(MODULE_MAP).map((id) => [id, moduleThumb(id)]))));
  }, []);
  return (
    <ClientCtx.Provider value={client}>
      <ViewCtx.Provider value={{ view, thumbs }}>
        {started ? <Shell view={view} setView={setView} /> : <TitleScreen client={client} onStart={() => setStarted(true)} />}
      </ViewCtx.Provider>
    </ClientCtx.Provider>
  );
}
