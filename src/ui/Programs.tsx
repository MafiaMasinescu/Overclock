import { useEffect, useRef } from "react";
import type { GameClient } from "../app/client";
import { getLang, t, taskName } from "../i18n";
import { DrumScene, ROUTINE_COLOR, stepIcon } from "../render/drumScene";
import { TASKS } from "../sim/content";
import { fmtNum, fmtPct } from "../sim/format";
import { assemble, bestTurns, coreRoom, inCore, install, legs, programSpeed, rings, ROUTINES, setCore, turnProgram, turnsFor, WORK, type RoutineDef } from "../sim/programs";
import type { RoutineId } from "../sim/types";
import { useClient } from "./hooks";
import { I } from "./icons";

/** Contracts that need a program right now, and those on offer. */
const wanted = (c: GameClient, id: RoutineId) => {
  const uses = (def: string) => TASKS.find((d) => d.id === def)?.phases.some((p) => p.routines.includes(id));
  return { now: c.game.activeTasks().filter((k) => uses(k.defId)).map((k) => k.defId), next: c.state.tasks.offers.filter((o) => uses(o) && !c.game.taskLockReason(o)) };
};

/** The drum. It has the whole page, because the programs are listed in the dock. */
export function Programs() {
  const c = useClient();
  const cv = useRef<HTMLCanvasElement>(null);
  const undo = c.ui.drumUndo.length;
  if (!c.ui.program || !c.state.library.cards[c.ui.program]) c.ui.program = slowest(c);
  useEffect(() => {
    const el = cv.current!, g = el.getContext("2d")!, scene = new DrumScene(c);
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene.frame(g, w, h, Math.min(0.05, (now - last) / 1000));
      last = now;
      el.style.cursor = scene.cursor();
    };
    raf = requestAnimationFrame(loop);
    const at = (e: PointerEvent): [number, number] => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e: PointerEvent) => { if (e.button === 0) scene.down(...at(e)); }, move = (e: PointerEvent) => scene.move(...at(e)), up = () => scene.up();
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      const id = c.ui.program;
      if (id && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { c.changeDrum(() => turnProgram(c.game, id, e.key === "ArrowLeft" ? -1 : 1), "place"); e.preventDefault(); }
      if (e.ctrlKey && e.key.toLowerCase() === "z") { c.undoDrum(); e.preventDefault(); }
    };
    el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("keydown", key); };
  }, [c]);
  return (
    <div className="workspace drum-page">
      <canvas ref={cv} data-tut="drum" />
      <div className="drum-head"><div className="kick">{t("prg.kick")}</div><h1>{t("rail.programs")}</h1></div>
      <div className="drum-key">
        <span><i className="w" />{t("prg.key.work")}</span>
        <span><i className="i" />{t("prg.key.wait")}</span>
        <span><i className="g" />{t("prg.key.ready")}</span>
      </div>
      <button className="btn sm ghost drum-undo" disabled={!undo} onClick={() => c.undoDrum()}><I.undo /> {t("build.tool.undo")}</button>
    </div>
  );
}

/** The program that would gain most, among those that are written. */
function slowest(c: GameClient): RoutineId | null {
  const own = ROUTINES.filter((r) => c.state.library.cards[r.id]);
  return own.sort((a, b) => programSpeed(c.game, a.id) - programSpeed(c.game, b.id))[0]?.id ?? null;
}

const speedColor = (v: number) => (v > 0.99 ? "var(--green)" : v >= 0.5 ? "#ffc24d" : "#ff8a80");

/** All programs, in the dock while the drum is open. The chosen one is explained and can be worked on. */
export function ProgramList() {
  const c = useClient();
  const g = c.game, lib = c.state.library, room = coreRoom(g);
  return (
    <section className="drawer open progs" style={{ ["--p" as string]: "#ffc24d" }} data-tut="programs-card">
      <div className="drawer-h"><div className="drawer-t"><i className="tick" /><b>{t("prg.library")}</b><span className="grow" /><span className="sub">{t(rings(g) > 1 ? "prg.drums" : "prg.drum")}{room > 0 ? " · " + t("prg.core_room", { n: Math.min(room, lib.core.length), m: room }) : ""}</span></div></div>
      {ROUTINES.map((r) => <ProgramRow key={r.id} r={r} />)}
    </section>
  );
}

function ProgramRow({ r }: { r: RoutineDef }) {
  const c = useClient();
  const g = c.game, own = c.state.library.cards[r.id], open = c.ui.program === r.id && !!own, v = programSpeed(g, r.id), core = inCore(g, r.id), uses = wanted(c, r.id);
  if (!own) {
    return (
      <div className="prog off">
        <i className="dot" /><span className="nm">{t("prg." + r.id)}</span>
        {uses.next.length > 0
          ? <button className="btn sm" onClick={() => { install(g, [r.id]); c.ui.program = r.id; c.handleEvents(); c.notify(); }}>{t("prg.write")}</button>
          : <span className="sub">{t("prg.later")}</span>}
      </div>
    );
  }
  const n = turnsFor(r.id, own), best = bestTurns(r.id), way = legs(r.id, own), job = [...uses.now, ...uses.next][0];
  return (
    <div className={"prog" + (open ? " open" : "")} style={{ ["--k" as string]: ROUTINE_COLOR[r.id] }}>
      <button className="prog-h" aria-expanded={open} onClick={() => { c.ui.program = r.id; c.notify(); }}>
        <i className="dot" /><span className="nm">{t("prg." + r.id)}</span>
        {uses.now.length > 0 && <em className="live" title={t("prg.running")} aria-label={t("prg.running")} />}
        <span className="meter"><i style={{ width: v * 100 + "%", background: speedColor(v) }} /></span><b style={{ color: speedColor(v) }}>{fmtPct(v)}</b>
      </button>
      {open && (
        <div className="prog-b">
          <p>{t("prgd." + r.id)}</p>
          <ol className="steps">
            {r.steps.map((k, i) => (
              <li key={i} title={t("step." + k)}>
                <img src={stepIcon(k, "#2b2114")} alt="" /><span>{t("step." + k)}</span>
                <span className="bar2"><u style={{ width: ((1 + WORK[k]) / 50) * 100 + "%" }} />{!core && way[i].wait > 0 && <s style={{ width: (way[i].wait / 50) * 100 + "%" }} />}</span>
              </li>
            ))}
          </ol>
          <div className="prog-sum">{core ? t("prg.core_on") : n === best ? t("prg.perfect") : t("prg.could", { n, m: best, x: fmtNum(n / best, n % best ? 1 : 0, getLang()) })}</div>
          <div className="prog-act">
            {g.hasFeature("assembler") && n > best && !core && <button className="btn sm primary" onClick={() => c.changeDrum(() => assemble(g, r.id), "relay")}>{t("prg.assemble")}</button>}
            {coreRoom(g) > 0 && <button className={"btn sm" + (core ? " cyan" : "")} aria-pressed={core} onClick={() => c.cmd(setCore(g, r.id, !core), "relay")}>{t(core ? "prg.core_out" : "prg.core_in")}</button>}
            {!core && <span className="turnby"><button className="tool" title={t("prg.turn_left")} onClick={() => c.changeDrum(() => turnProgram(g, r.id, -1), "place")}>◀</button><button className="tool" title={t("prg.turn_right")} onClick={() => c.changeDrum(() => turnProgram(g, r.id, 1), "place")}>▶</button></span>}
          </div>
          {job && <div className="sub">{t(uses.now.length ? "prg.for_now" : "prg.for_next", { x: taskName(job) })}</div>}
        </div>
      )}
    </div>
  );
}

/** Which programs a contract runs, and how well they are written. Leads to the drum. */
export function ProgramChips({ ids }: { ids: RoutineId[] }) {
  const c = useClient();
  if (!ids.length) return null;
  return (
    <div className="pchips">
      {[...new Set(ids)].map((id) => {
        const own = !!c.state.library.cards[id], v = programSpeed(c.game, id);
        return <button key={id} style={{ ["--k" as string]: ROUTINE_COLOR[id] }} title={t("prgd." + id)} onClick={() => { if (!own) { install(c.game, [id]); c.handleEvents(); } c.ui.program = id; c.setWorkspace("programs"); }}><i className="dot" />{t("prg." + id)}<b style={{ color: speedColor(v) }}>{fmtPct(v)}</b></button>;
      })}
    </div>
  );
}
