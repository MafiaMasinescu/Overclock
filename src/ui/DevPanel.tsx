import { useEffect, useRef, useState } from "react";
import { JUMPS, type JumpId } from "../app/jumps";
import { t } from "../i18n";
import { useClient } from "./hooks";
import { I } from "./icons";

const GIVE = ["cash add 10000", "cash add 100000", "research add 100", "rep 5"];
const DO = ["task complete", "research finish", "research all", "telegram", "moth", "thermal stress 20"];
const TIME = ["time 1", "time 10", "time 50", "simulate 600", "simulate 6000"];

/** Developer mode: jumps through the campaign, the usual cheats as buttons, and the command line underneath. */
export function DevPanel() {
  const c = useClient();
  const [lines, setLines] = useState<string[]>([t("con.help")]);
  const [val, setVal] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const open = c.ui.consoleOpen;
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  if (!open) return null;
  const close = () => { c.ui.consoleOpen = false; c.notify(); };
  const say = (cmd: string, out: string) => setLines((l) => [...l.slice(-30), "> " + cmd, out]);
  const run = (cmd: string) => say(cmd, c.debug(cmd));
  const row = (label: string, cmds: string[]) => <div className="dev-row"><span>{t(label)}</span>{cmds.map((x) => <button key={x} className="btn sm" title={x} onClick={() => run(x)}>{t("con.c." + x)}</button>)}</div>;
  return (
    <div className="console">
      <div className="dev-h"><b>{t("con.title")}</b><span className="grow" /><button className="xbtn" aria-label={t("common.close")} onClick={close}><I.x /></button></div>
      <div className="dev-row"><span>{t("con.jump")}</span>{(Object.keys(JUMPS) as JumpId[]).map((id) => <button key={id} className="btn sm" onClick={() => { c.jump(id); say(id, "ok"); }}>{t("con.j." + id)}</button>)}</div>
      {c.jumped && <p className="dev-note">{t("con.jumped")}</p>}
      {row("con.give", GIVE)}{row("con.do", c.game.era.signature === "traffic" ? [...DO, "outage"] : DO)}{row("con.time", TIME)}
      <div className="out">{lines.join("\n")}</div>
      <input ref={input} value={val} placeholder="> " onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter" && val.trim()) { run(val); setVal(""); }
        if (e.key === "Escape" || e.key === "`") close();
      }} />
    </div>
  );
}
