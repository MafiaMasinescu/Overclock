import { useEffect, useState } from "react";
import type { GameClient } from "../app/client";
import type { GridView } from "../render/GridView";
import { ClientCtx, ViewCtx, useClient } from "./hooks";
import { Header } from "./Header";
import { Rail } from "./Rail";
import { CanvasHost, FloatTools, DesignBanner, Flash, EventLog, BenchWindow } from "./CanvasArea";
import { BuildTray } from "./BuildTray";
import { RightStack } from "./RightStack";
import { Operations } from "./Operations";
import { Research } from "./Research";
import { Museum, Achievements, Settings } from "./Meta";
import { Prologue } from "./Prologue";
import { Tutorial } from "./Tutorial";
import { ApplyModal, BenchResult, Toasts, TagInfo, Console, InfoLens } from "./Modals";
import { Reveal, TitleScreen } from "./Cinematics";
import { Desk } from "./Desk";
import { Wire } from "./Wire";
import { moduleThumb } from "../render/art";
import { MODULES } from "../sim/content";
import { t } from "../i18n";

function Shell({ view, setView }: { view: GridView | null; setView: (v: GridView | null) => void }) {
  const c = useClient();
  const s = c.state;
  const ws = c.ui.workspace;
  // the prologue stays up until the player leaves its "delivered" page; skipped or loaded games bypass it
  const proOpen = s.prologue.phase !== "done" || (!c.ui.prologueSeen && !s.tutorial.skipped && !s.design && Object.keys(s.facility.live.modules).length === 0);
  const setProOpen = (_v: boolean) => { c.ui.prologueSeen = true; c.notify(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement;
      if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT")) return;
      const k = e.key.toLowerCase();
      if (e.key === "`") { c.ui.consoleOpen = !c.ui.consoleOpen; c.notify(); e.preventDefault(); return; }
      if (c.ui.revealOpen) return;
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
        case "b": if (s.prologue.phase === "done") c.enterBuild(); break;
        case "o": c.setWorkspace("operations"); break;
        case "r": c.setWorkspace("research"); break;
        case "m": c.setWorkspace("museum"); break;
        case "h": c.toggleHeatmap(); break;
        case "d": c.cmd(c.game.triggerPulse()); break;
        case "q": c.rotate(-1); break;
        case "e": c.rotate(1); break;
        case "v": c.setTool("select"); break;
        case "p": if (s.design || s.prologue.phase === "done") c.setTool("power"); break;
        case "c": if (s.design || s.prologue.phase === "done") c.setTool("data"); break;
        case "x": if (s.design) c.setTool("delete"); break;
        case "i": if (c.ui.selection?.kind === "module") { c.ui.infoLens = c.ui.selection.id; c.notify(); } break;
        case "delete": case "backspace":
          if (s.design && c.ui.selection?.kind === "module") { c.cmd(c.game.removeModule(c.ui.selection.id), "remove"); c.select(null); }
          else if (s.design && c.ui.areaSel.length) { for (const id of c.ui.areaSel) c.game.removeModule(id); c.ui.areaSel = []; c.cmd({ ok: true }, "remove"); }
          break;
        case "escape":
          if (c.ui.applyOpen) { c.ui.applyOpen = false; c.notify(); }
          else if (c.ui.benchView) { c.ui.benchView = null; c.notify(); }
          else if (c.ui.infoTag) { c.ui.infoTag = null; c.notify(); }
          else if (c.ui.infoLens) { c.ui.infoLens = null; c.notify(); }
          else if (c.ui.tool !== "select" || c.ui.cableFrom) c.setTool("select");
          else if (ws !== "build") c.setWorkspace("build");
          else if (c.ui.selection || c.ui.areaSel.length) { c.ui.areaSel = []; c.select(null); }
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [c, s, ws]);

  const cls = "app crt" + (c.settings.reducedEffects ? " reduced" : "") + (s.campaign.revealed ? " transistor" : "");
  return (
    <div className={cls}>
      <Header />
      <Rail />
      <main className="center">
        <div className="canvas-wrap">
          <CanvasHost onView={setView} />
          {ws === "build" && <DesignBanner />}
          <Flash />
          <FloatTools view={view} />
          <Wire />
          <EventLog />
          <BenchWindow />
          {ws === "operations" && <Operations />}
          {ws === "research" && <Research />}
          {ws === "museum" && <Museum />}
          {ws === "achievements" && <Achievements />}
          {ws === "settings" && <Settings />}
          {ws !== "build" && <button className="btn sm ghost ws-close" style={{ zIndex: 9, position: "absolute" }} onClick={() => c.setWorkspace("build")}>✕ {t("common.close")}</button>}
        </div>
        {ws === "build" && s.prologue.phase === "done" && (s.design ? <BuildTray /> : <Desk />)}
      </main>
      <RightStack />
      {c.paused && !proOpen && <div className="paused-tag">{t("hdr.paused")}</div>}
      <Toasts />
      <ApplyModal />
      <BenchResult />
      <TagInfo />
      <InfoLens />
      <Console />
      {proOpen && <Prologue onDone={() => setProOpen(false)} />}
      <Tutorial />
      {c.ui.revealOpen && <Reveal />}
    </div>
  );
}

export function App({ client }: { client: GameClient }) {
  const [view, setView] = useState<GridView | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [started, setStarted] = useState(false);
  useEffect(() => {
    // artwork uses the display font for its engraved plates
    void document.fonts.ready.then(() => setThumbs(Object.fromEntries(MODULES.map((m) => [m.id, moduleThumb(m.id)]))));
  }, []);
  return (
    <ClientCtx.Provider value={client}>
      <ViewCtx.Provider value={{ view, thumbs }}>
        {started ? <Shell view={view} setView={setView} /> : <TitleScreen client={client} onStart={() => setStarted(true)} />}
      </ViewCtx.Provider>
    </ClientCtx.Provider>
  );
}
