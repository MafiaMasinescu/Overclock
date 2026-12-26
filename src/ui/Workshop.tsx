import { useState } from "react";
import { t, modName, resName, getLang } from "../i18n";
import { catalogShows } from "../app/unlocks";
import { MODULES, MODULE_MAP, TIERS } from "../sim/content";
import { fanHitsCompute } from "../sim/layout";
import { fmtBytes, fmtCash, fmtFlops, fmtW } from "../sim/format";
import type { ModuleDef } from "../sim/types";
import { useClient, useThumbs } from "./hooks";
import { I } from "./icons";
import { Thumb, TierHead, TierSwitch, tierName, useTiers } from "./widgets";

/** The one number that tells two parts of the same kind apart. */
export function headline(m: ModuleDef): string {
  if (m.computeFlops) return fmtFlops(m.computeFlops);
  if (m.memoryBytes) return fmtBytes(m.memoryBytes);
  if (m.supplyW) return "+" + fmtW(m.supplyW);
  if (m.extractionW) return "−" + fmtW(m.extractionW) + " " + t("insp.heat").toLowerCase();
  if (m.fanStrength) return t("ws.range", { n: m.fanRange });
  return "";
}

/** Everything about a part while the pointer rests on it, shown beside the dock. */
function PartCard({ id, top }: { id: string; top: number }) {
  const c = useClient();
  const thumbs = useThumbs();
  const m = MODULE_MAP[id];
  const locked = !c.game.isModuleUnlocked(id), tiers = useTiers();
  return (
    <div className="partcard" style={{ top: Math.min(top, window.innerHeight - 330) }}>
      <div className="pc-h"><Thumb src={thumbs[id]} size={74} /><div><b>{modName(id)}</b><span className="today">{t("today." + id)}</span></div></div>
      <p>{t("modd." + id)}</p>
      <p className="pc-today">{t("todayd." + id)}</p>
      <div className="kv">
        {tiers.length > 1 && <><span className="k">{t("tier.label")}</span><span className="v">{tierName(m.era)}</span></>}
        <span className="k">{t("ws.size")}</span><span className="v">{m.w}×{m.h}</span>
        {m.computeFlops > 0 && <><span className="k">{t("insp.compute")}</span><span className="v">{fmtFlops(m.computeFlops)} · {t("tasks.digits", { n: m.precisionDigits })}</span></>}
        {m.memoryBytes > 0 && <><span className="k">{t("insp.memory")}</span><span className="v">{fmtBytes(m.memoryBytes)} · {fmtBytes(m.bandwidthBps)}/s</span></>}
        {m.supplyW > 0 && <><span className="k">{t("insp.supply")}</span><span className="v">{fmtW(m.supplyW)}</span></>}
        {m.loadW > 0 && <><span className="k">{t("insp.power")}</span><span className="v">{fmtW(m.loadW)}</span></>}
        <span className="k">{t("insp.heat")}</span><span className="v">{fmtW(m.heatW)}</span>
      </div>
      {locked && <div className="alert"><I.lock /> {t("build.unlock_by", { r: resName(m.unlock!) })}</div>}
    </div>
  );
}

/** Design Mode's half of the dock: hardware, tools, and the bill. */
export function Workshop() {
  const c = useClient();
  const thumbs = useThumbs();
  const s = c.state, ui = c.ui, g = c.game;
  const d = s.design!;
  const lang = getLang();
  const [bpName, setBpName] = useState("");
  const [peek, setPeek] = useState<{ id: string; top: number } | null>(null);
  const inv = s.inventory.items;
  const mods = d.draft.modules;
  const usedInv = new Set(Object.values(mods).map((m) => m.invUid).filter(Boolean));
  const bpOk = g.hasFeature("blueprints");
  const cables = c.has("cables");
  const tabs = [{ id: "catalog" as const, n: 0 }, ...(inv.length || c.has("catalog") ? [{ id: "inventory" as const, n: inv.length }] : []), ...(c.has("blueprints") || bpOk ? [{ id: "blueprints" as const, n: s.blueprints.list.length }] : [])];
  const tab = tabs.some((x) => x.id === ui.trayTab) ? ui.trayTab : "catalog";
  const drafted = new Set(Object.values(mods).map((m) => m.defId));
  const nextCore = ["tube-accumulator", "master-programmer", "function-table"].find((id) => !drafted.has(id) && !(id === "function-table" && drafted.has("mercury-delay-line")));
  const sel = ui.selection?.kind === "module" ? mods[ui.selection.id] : undefined;
  // the newest tier comes first, because that is what the player came for
  const tiers = useTiers(), tier = tiers.length > 1 && ui.tier && tiers.includes(ui.tier) ? ui.tier : null;
  const parts = MODULES.filter((m) => catalogShows(g, m.id) && (!tier || m.era === tier)).sort((a, b) => TIERS.indexOf(b.era) - TIERS.indexOf(a.era) || a.sort - b.sort);
  const stock = inv.filter((it) => !tier || MODULE_MAP[it.defId].era === tier);
  const cls = (k: typeof ui.tool, extra = "") => "tool" + (ui.tool === k ? " on " + extra : "");

  let hint = "";
  if (ui.tool === "place") hint = t("build.place_hint");
  else if (ui.tool === "power" || ui.tool === "data") hint = ui.cableFrom ? t("build.cable_from", { name: modName(mods[ui.cableFrom]?.defId ?? "") }) : t("build.cable_hint");
  else if (ui.tool === "delete") hint = t("build.delete_hint");
  else if (ui.tool === "stamp") hint = t("build.place_hint");
  else if (bpOk) hint = t("build.select_hint");
  else hint = t("build.pick_hint");

  const saveBp = () => {
    if (!c.cmd(g.saveBlueprint(bpName || "CPU-S" + (s.blueprints.list.length + 1), ui.areaSel), "phaseComplete")) return;
    setBpName(""); ui.areaSel = []; ui.trayTab = "blueprints";
  };

  return (
    <section className="workshop" data-tut="tray">
      {tabs.length > 1 && (
        <div className="ws-tabs">
          {tabs.map((x) => <button key={x.id} data-tut={"tab-" + x.id} className={tab === x.id ? "on" : ""} onClick={() => { ui.trayTab = x.id; c.notify(); }}>{t("build." + x.id)}{x.id !== "catalog" && <i>{x.n}</i>}</button>)}
        </div>
      )}
      <div className="ws-tools">
        <button className={cls("select")} data-tip-up={t("build.tool.select")} onClick={() => c.setTool("select")}><I.select /></button>
        {cables && <button className={cls("power", "power")} data-tip-up={t("build.tool.power")} onClick={() => c.setTool("power")}><I.cablePower /></button>}
        {cables && <button className={cls("data", "data")} data-tip-up={t("build.tool.data")} onClick={() => c.setTool("data")}><I.cableData /></button>}
        <button className="tool" data-tip-up={t("build.tool.rotate")} onClick={() => c.rotate(1)}><I.rotate /></button>
        <button className={cls("delete", "del")} data-tip-up={t("build.tool.delete")} onClick={() => c.setTool("delete")}><I.trash /></button>
        {cables && <button className="tool wide" data-tut="tool-autoroute" onClick={() => c.cmd(g.autoRoute(), "relay")}><I.route /> {t("build.tool.autoroute")}</button>}
      </div>
      {ui.areaSel.length > 0 && bpOk ? (
        <div className="ws-bp">
          <input value={bpName} onChange={(e) => setBpName(e.target.value)} placeholder={t("build.bp_name")} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") saveBp(); }} />
          <button className="btn sm primary" data-tut="tool-blueprint" onClick={saveBp}><I.blueprint /> {t("build.bp_save", { n: ui.areaSel.length })}</button>
        </div>
      ) : sel && ui.tool === "select" ? (
        <div className="ws-sel">
          <Thumb src={thumbs[sel.defId]} size={34} /><b>{modName(sel.defId)}</b>
          <button className="linkbtn" onClick={() => c.openWiki("module:" + sel.defId)}><I.wiki size={14} />Wiki</button>
        </div>
      ) : <div className="ws-hint">{hint}</div>}

      {(tab === "catalog" || (tab === "inventory" && inv.length > 0)) && <TierSwitch value={tier} onPick={(e) => { ui.tier = e; c.notify(); }} tut={tab === "catalog"} />}
      <div className={"ws-list " + tab} onScroll={() => setPeek(null)} onMouseLeave={() => setPeek(null)}>
        {tab === "catalog" && parts.map((m, i) => {
          const open = g.isModuleUnlocked(m.id);
          const owned = inv.filter((i) => i.defId === m.id && !usedInv.has(i.uid)).length;
          const cost = g.price(m.id), afford = s.economy.cash - cost >= -4000;
          return [
            !tier && tiers.length > 1 && m.era !== parts[i - 1]?.era && <TierHead key={m.era} era={m.era} />,
            <button key={m.id} data-tut={"catalog-" + m.id + (m.id === nextCore ? " catalog-next" : "")} className={"part" + (ui.placeDef === m.id && !ui.placeInv ? " on" : "") + (open ? "" : " locked")}
              aria-disabled={!open} onClick={() => open && c.pickModule(m.id)} onMouseEnter={(e) => setPeek({ id: m.id, top: e.currentTarget.getBoundingClientRect().top })}>
              <Thumb src={thumbs[m.id]} />
              <span className="nm">{modName(m.id)}</span>
              <span className={"price" + (afford ? "" : " no")}>{open ? fmtCash(cost, lang) : <I.lock />}</span>
              <span className="st"><em className="today">{t("today." + m.id)}</em>{open ? headline(m) : t("ws.need_research")}</span>
              {owned > 0 && <span className="own">{t("ws.owned", { n: owned })}</span>}
            </button>,
          ];
        })}
        {tab === "inventory" && (inv.length === 0 ? <div className="ws-empty">{t("build.empty_inventory")}</div> : stock.length === 0 ? <div className="ws-empty">{t("tier.none")}</div> : stock.map((it) => {
          const used = usedInv.has(it.uid), def = MODULE_MAP[it.defId];
          const q = (it.bin.compute + it.bin.efficiency + it.bin.thermal + it.bin.stability) / 4;
          return (
            <div key={it.uid} className={"part" + (ui.placeInv === it.uid ? " on" : "") + (used ? " locked" : "")} onClick={() => !used && c.pickModule(it.defId, it.uid)}>
              <Thumb src={thumbs[it.defId]} />
              <span className="nm">{modName(it.defId)}</span>
              <button className="btn sm ghost price" onClick={(e) => { e.stopPropagation(); c.cmd(g.sellInventory(it.uid), "cash"); }}>{t("common.sell")} {fmtCash(def.cost * 0.6, lang)}</button>
              <span className="st" style={{ color: q >= 1 ? "var(--green)" : "var(--orange)" }}>{t("ws.quality", { p: (q * 100).toFixed(0) })}</span>
            </div>
          );
        }))}
        {tab === "blueprints" && (!bpOk ? <div className="ws-empty"><I.lock /> {t("build.blueprints_locked")}</div> : s.blueprints.list.length === 0 ? <div className="ws-empty">{t("build.empty_blueprints")}</div> : s.blueprints.list.map((bp) => (
          <div key={bp.id} className={"part bp" + (ui.stampBp === bp.id ? " on" : "")} onClick={() => c.pickBlueprint(bp.id)}>
            <BlueprintMini bp={bp} />
            <span className="nm">{bp.name}</span><span className="price">{fmtCash(bp.cost, lang)}</span>
            <span className="st">{t("insp.cluster_modules", { n: bp.modules.length })} · {bp.w}×{bp.h} · {fmtFlops(bp.flops)} · {fmtW(bp.powerW)}</span>
            <button className="xbtn" aria-label={t("common.delete")} onClick={(e) => { e.stopPropagation(); c.cmd(g.deleteBlueprint(bp.id), "remove"); }}><I.x /></button>
          </div>
        )))}
      </div>
      {peek && tab === "catalog" && <PartCard id={peek.id} top={peek.top} />}
    </section>
  );
}

/** The bill, always at the bottom of the dock, where the Design Mode button was. */
export function DesignBill() {
  const c = useClient();
  const d = c.state.design!;
  const lang = getLang();
  const p = c.game.previewApply();
  const dirty = !!p && p.added.length + p.removed.length + p.moved.length + p.routesChanged > 0;
  const fan = dirty && fanHitsCompute(d.draft, c.state.facility.width, c.state.facility.height);
  return (
    <div className="dock-foot bill-foot">
      <div className="bf-row">
        <button className="tool" data-tip-up={t("build.tool.undo")} disabled={!d.undo.length} onClick={() => c.cmd(c.game.undoDesign(), "click")}><I.undo /></button>
        <button className="tool" data-tip-up={t("build.tool.redo")} disabled={!d.redo.length} onClick={() => c.cmd(c.game.redoDesign(), "click")}><I.redo /></button>
        <span className="bf-total">{t("apply.total")}<b className={p && !p.canAfford ? "no" : ""}>{fmtCash(p?.total ?? 0, lang)}</b></span>
      </div>
      <div className="bf-row">
        <button className="btn ghost" data-tut={dirty ? undefined : "leave-design"} onClick={() => c.leaveDesign()}>{t(dirty ? "build.cancel" : "build.exit")}</button>
        <button className="btn primary grow" data-tut={"tool-apply" + (fan ? " tool-apply-fan" : "") + (dirty ? " leave-design" : "")} disabled={!dirty} onClick={() => { c.ui.applyOpen = true; c.notify(); }}>{t("build.apply")}</button>
      </div>
    </div>
  );
}

export function BlueprintMini({ bp }: { bp: { w: number; h: number; modules: { defId: string; dx: number; dy: number; rot: number }[]; routes: { kind: string; path: { x: number; y: number }[] }[] } }) {
  const thumbs = useThumbs();
  const s = Math.min(64 / bp.w, 36 / bp.h, 18);
  return (
    <svg className="bpmini" width={bp.w * s} height={bp.h * s} viewBox={`0 0 ${bp.w * s} ${bp.h * s}`}>
      {bp.routes.map((r, i) => <polyline key={i} points={r.path.map((p) => `${(p.x + 0.5) * s},${(p.y + 0.5) * s}`).join(" ")} fill="none" stroke={r.kind === "power" ? "#ff7a1a" : "#4fd8ff"} strokeWidth={1.2} opacity={0.8} />)}
      {bp.modules.map((m, i) => {
        const def = MODULE_MAP[m.defId];
        const rw = m.rot % 180 ? def.h : def.w, rh = m.rot % 180 ? def.w : def.h;
        const w = def.w * s, h = def.h * s, cx = (m.dx + rw / 2) * s, cy = (m.dy + rh / 2) * s;
        return <image key={i} href={thumbs[m.defId]} x={cx - w / 2} y={cy - h / 2} width={w} height={h} transform={`rotate(${m.rot} ${cx} ${cy})`} />;
      })}
    </svg>
  );
}
