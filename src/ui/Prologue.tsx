import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { t, getLang } from "../i18n";
import { MachineScene } from "../render/machineScene";
import { bakeCalculator } from "../render/office";
import { RoomScene } from "../render/roomScene";
import { fit, type Scene } from "../render/scene";
import { BALANCE } from "../sim/content";
import { fmtCash, fmtDuration, fmtNum } from "../sim/format";
import { buyCalculator, deliverTable, endPrologue, filled, openDoors, printed, PRINT_TICKS, prologueHint, readWiring, ROOM, secondsLeft, sheet, startRun, tablesDone, valueAfter, yearsByHand } from "../sim/prologue";
import { useClient } from "./hooks";
import { I } from "./icons";
import { MemoCard } from "./Tutorial";

/** The room, and later the borrowed machine, on the exact spot where the hall will be. */
export function PrologueStage() {
  const c = useClient();
  const cv = useRef<HTMLCanvasElement>(null);
  const phase = c.state.prologue.phase, over = phase === "done", panel = useRef(false);
  if (!over) panel.current = phase === "panel" || phase === "won";
  const machine = panel.current;
  const [gone, setGone] = useState(over);
  // it fades into the empty hall, which is the same room
  useEffect(() => { if (!over) { setGone(false); return; } const id = setTimeout(() => setGone(true), 1100); return () => clearTimeout(id); }, [over]);
  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const g = el.getContext("2d")!, scene: Scene = machine ? new MachineScene(c) : new RoomScene(c);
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
    const at = (e: PointerEvent) => { const r = el.getBoundingClientRect(), f = fit(r.width, r.height); return { x: (e.clientX - r.left - f.x) / f.z, y: (e.clientY - r.top - f.y) / f.z }; };
    const down = (e: PointerEvent) => { if (e.button === 0) { scene.move(at(e)); scene.down(at(e)); } }, move = (e: PointerEvent) => scene.move(at(e)), up = (e: PointerEvent) => scene.up(at(e));
    el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { cancelAnimationFrame(raf); scene.destroy(); el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [c, machine, gone]);
  return gone ? null : <canvas className={"pro-stage" + (over ? " leaving" : "")} ref={cv} key={machine ? "machine" : "room"} />;
}

const W = 300, H = 104;
/** Height over time. A slip shows as a break in the curve long before anybody finds the row. */
function Curve({ values, truth }: { values: number[]; truth: number[] }) {
  const top = Math.max(...truth) * 1.3, X = (i: number) => 10 + ((i + 1) / truth.length) * (W - 20), Y = (v: number) => H - 14 - (v / top) * (H - 24);
  const line = (vs: number[]) => [`10,${Y(0)}`, ...vs.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`)].join(" ");
  return (
    <svg className="ft-curve" viewBox={`0 0 ${W} ${H}`}>
      <defs><pattern id="ft-grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="rgba(60,110,140,.28)" strokeWidth=".5" /></pattern></defs>
      <rect width={W} height={H} fill="url(#ft-grid)" /><path d={`M10 6V${Y(0)}H${W - 6}`} fill="none" stroke="#5a4628" />
      <polyline points={line(truth)} className="aim" />
      <polyline points={line(values)} className="ink" />
      {values.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="2.2" className="dot" />)}
      <text x={W - 8} y={H - 4} textAnchor="end">s</text><text x="14" y="13">m</text>
    </svg>
  );
}

/** The table on paper, filled in cell by cell as the sheets move through the room. */
function FiringTable() {
  const c = useClient();
  const p = c.state.prologue, rows = sheet(p), left = secondsLeft(p), many = rows.length > 8;
  const num = (v: number) => fmtNum(v, 1, getLang());
  let done = p.rows.findIndex((r) => r.stage < 3);
  if (done < 0) done = rows.length;
  return (
    <section className={"ftable" + (many ? " many" : "")}>
      <header><b>{t("pro.table", { n: 6 + p.table })}</b></header>
      {left !== null && <div className={"ft-due" + (left < 25 ? " late" : "")}><span>{t("pro.due")}</span><i><u style={{ width: (left / ROOM.tables[p.table].dueSec!) * 100 + "%" }} /></i><b>{fmtDuration(left)}</b></div>}
      <Curve values={rows.slice(0, done).map((r) => r.height)} truth={rows.map((r) => r.truth)} />
      <div className="ft-rows">
        <div className="h"><span /><span>{t("pro.col.time")}</span><span>{t("pro.col.speed")}</span><span>× {fmtNum(ROOM.stepSec, 1, getLang())}</span><span>{t("pro.col.height")}</span><span /></div>
        {p.rows.map((r, i) => {
          const at = r.by ? p.people[r.by]!.at : null, cell = (k: number, v: number, name: string) => <span className={at === name ? "now" : ""}>{r.stage >= k ? num(v) : ""}</span>;
          return (
            <div key={i} className={(r.checked ? "ok" : "") + (r.redone && r.stage < 3 ? " back" : "")}>
              <span>{i + 1}</span><span>{num((i + 1) * ROOM.stepSec)}</span>{cell(1, rows[i].speed, "lookup")}{cell(2, rows[i].step, "multiply")}{cell(3, rows[i].height, "add")}
              <span>{r.checked ? <I.check size={11} /> : at === "check" ? <em className="eye" /> : ""}</span>
            </div>
          );
        })}
      </div>
      {left === 0 && <p>{t("pro.late")}</p>}
    </section>
  );
}

/** Romanian counts "19 ani" but "20 de ani". */
const yearsText = (n: number) => t("pro.years", { n, de: n % 100 === 0 || n % 100 >= 20 ? "de " : "" });

/** Years by hand against hours by machine. */
function Versus({ machine }: { machine: boolean }) {
  const p = useClient().state.prologue;
  const years = Math.round(yearsByHand(p, BALANCE.secondsPerYear));
  return (
    <section className="versus">
      <div><span>{t("pro.by_hand")}</span><b>{yearsText(years)}</b><i style={{ width: "100%" }} /></div>
      <div className={machine ? "m" : "q"}><span>{t("pro.by_machine")}</span><b>{machine ? t("pro.hours") : "?"}</b><i style={{ width: machine ? "0.6%" : 0 }} /></div>
    </section>
  );
}

function PanelCard() {
  const c = useClient();
  const p = c.state.prologue, w = p.run?.wiring ?? (p.lastFault ? readWiring(p.cables) : undefined), truth = Array.from({ length: PRINT_TICKS.length }, (_, i) => valueAfter(["mult", "acc"], i)), n = tablesDone(p);
  const age = p.run ? p.tick - p.run.startTick : w && w.fault === p.lastFault ? Infinity : 0, out = p.phase === "won" ? truth : w ? PRINT_TICKS.filter((x) => x <= age).map((_, i) => printed(w, i)).filter((v): v is number => v !== null) : [];
  return (
    <section className="ftable">
      <header><b>{t("pro.tables")}</b><span className="count">{fmtNum(n, 0, getLang())} / {fmtNum(ROOM.order, 0, getLang())}</span></header>
      <Curve values={out} truth={truth} />
      {p.phase === "panel" && <p>{t("pro.pull")}</p>}
    </section>
  );
}

export function PrologueDock() {
  const c = useClient();
  const g = c.game, p = c.state.prologue, lang = getLang(), hint = prologueHint(p);
  const marchant = useMemo(() => bakeCalculator().toDataURL(), []);
  const wrong = sheet(p).findIndex((r, i) => p.rows[i].stage === 3 && Math.abs(r.height - r.truth) > 0.05), back = p.rows.findIndex((r) => r.redone && r.stage < 3);
  const params = { n: (hint === "caught" ? back : wrong) + 1, years: yearsText(Math.round(yearsByHand(p, BALANCE.secondsPerYear))) };
  const noted = hint === "power" || hint === "order" || hint === "won";
  const left = p.rows.filter((r) => r.stage < 3).length, checked = p.table === 0 || p.rows.every((r) => r.checked);
  let foot: ReactNode;
  if (p.phase === "room") foot = <button className={"btn enter " + (filled(p) && checked ? "primary beckon" : "")} disabled={left > 0} onClick={() => c.cmd(deliverTable(g))}>{left ? (left === 1 ? t("pro.row_left") : t("pro.rows_left", { n: left })) : t(checked ? "pro.deliver" : "pro.deliver_raw")}</button>;
  else if (p.phase === "offer") foot = <button className="btn primary enter beckon" onClick={() => c.cmd(openDoors(g), "transistorReveal")}>{t("pro.doors")}</button>;
  else if (p.phase === "panel") foot = <button className={"btn cyan enter" + (hint === "start" ? " beckon" : "")} disabled={!!p.run} onClick={() => c.cmd(startRun(g), "benchmarkStart")}>{t(p.run ? "pro.stop" : "pro.start")}</button>;
  else foot = <button className="btn cyan enter beckon" onClick={() => c.cmd(endPrologue(g), "apply")}><I.build size={18} />{t("pro.build")}</button>;
  return (
    <aside className="dock">
      <div className="dock-body">
        <MemoCard text={t("pro.m." + hint, params)} note={noted ? t("pro.n." + hint) : ""} />
        {p.phase === "offer" && (
          <div className="telegram"><div className="tg-h"><b>TELEGRAM</b><span>{t("wire.no", { n: 40 })}</span></div>
            <p>{t("pro.wire", { n: fmtNum(ROOM.order, 0, lang) }).split(" STOP").filter(Boolean).map((l, i) => <span key={i}>{l.trim()} <i>STOP</i></span>)}</p></div>
        )}
        {(p.phase === "offer" || p.phase === "won") && <Versus machine={p.phase === "won"} />}
        {p.phase === "room" && p.table > 0 && (
          <button className={"part marchant" + (p.calculator ? " bought" : hint === "pile" ? " beckon" : "")} disabled={p.calculator} onClick={() => c.cmd(buyCalculator(g), "cash")}>
            <img className="modthumb" src={marchant} alt="" draggable={false} /><span className="nm">{t("pro.calculator")}</span>
            <span className="price">{p.calculator ? <I.check /> : fmtCash(ROOM.calculator.cost, lang)}</span><span className="st">{t(p.calculator ? "pro.calculator_on" : "pro.calculator_desc")}</span>
          </button>
        )}
        {p.phase === "room" && <FiringTable />}
        {(p.phase === "panel" || p.phase === "won") && <PanelCard />}
      </div>
      <div className="dock-foot">
        {foot}
        {p.phase !== "won" && (
          <div className="pro-skip">
            <button className="linkbtn" onClick={() => c.cmd(endPrologue(g, true), "apply")}>{t("pro.skip")}</button>
            <button className="linkbtn" onClick={() => c.cmd(g.skipTutorial(), "apply")}>{t("pro.skip_all")}</button>
          </div>
        )}
      </div>
    </aside>
  );
}
