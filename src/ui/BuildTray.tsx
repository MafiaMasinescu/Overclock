import { useState } from "react";
import { t, modName, resName, getLang } from "../i18n";
import { MODULES, MODULE_MAP } from "../sim/content";
import { fmtCash, fmtFlops, fmtW } from "../sim/format";
import { useClient, useThumbs } from "./hooks";
import { I } from "./icons";
import { Thumb } from "./widgets";

const CATS = ["all", "power", "compute", "control", "memory", "io", "cooling"];

export function BuildTray() {
  const c = useClient();
  const thumbs = useThumbs();
  const s = c.state, ui = c.ui;
  const d = s.design;
  const lang = getLang();
  const [bpName, setBpName] = useState("");
  const inv = s.inventory.items;
  const usedInv = new Set(Object.values(d?.draft.modules ?? {}).map((m) => m.invUid).filter(Boolean));
  const bpOk = c.game.hasFeature("blueprints");
  const tool = (k: typeof ui.tool, cls = "") => "tool" + (ui.tool === k ? " on " + cls : "");
  const preview = d ? c.game.previewApply() : null;
  const dirty = !!preview && (preview.added.length + preview.removed.length + preview.moved.length + preview.routesChanged > 0);

  const drafted = new Set(Object.values(d?.draft.modules ?? {}).map((m) => m.defId));
  const nextCore = ["tube-accumulator", "master-programmer", "function-table"].find((id) => !drafted.has(id) && !(id === "function-table" && drafted.has("mercury-delay-line")));
  return (
    <div className="tray" data-tut="tray">
      <div className="tray-bar">
        <button className={"tab" + (ui.trayTab === "catalog" ? " on" : "")} onClick={() => { ui.trayTab = "catalog"; c.notify(); }}>{t("build.catalog")}</button>
        <button className={"tab" + (ui.trayTab === "inventory" ? " on" : "")} onClick={() => { ui.trayTab = "inventory"; c.notify(); }}>{t("build.inventory")}<span className="n">{inv.length}</span></button>
        <button className={"tab" + (ui.trayTab === "blueprints" ? " on" : "")} data-tut="tab-blueprints" onClick={() => { ui.trayTab = "blueprints"; c.notify(); }}>{t("build.blueprints")}<span className="n">{s.blueprints.list.length}</span></button>
        <span className="sep" />
        {d ? (
          <>
            <button className={tool("select")} data-tip-up={t("build.tool.select")} onClick={() => c.setTool("select")}><I.select /></button>
            <button className={tool("power", "power")} data-tip-up={t("build.tool.power")} onClick={() => c.setTool("power")}><I.cablePower /></button>
            <button className={tool("data", "data")} data-tip-up={t("build.tool.data")} onClick={() => c.setTool("data")}><I.cableData /></button>
            <button className={tool("delete", "del")} data-tip-up={t("build.tool.delete")} onClick={() => c.setTool("delete")}><I.trash /></button>
            <button className="tool" data-tip-up={t("build.tool.rotate")} onClick={() => c.rotate(1)}><I.rotate /></button>
            <button className="tool" data-tut="tool-autoroute" onClick={() => c.cmd(c.game.autoRoute(), "relay")}><I.route /> {t("build.tool.autoroute")}</button>
            <span className="sep" />
            <button className="tool" data-tip-up={t("build.tool.undo")} disabled={!d.undo.length} onClick={() => c.cmd(c.game.undoDesign(), "click")}><I.undo /></button>
            <button className="tool" data-tip-up={t("build.tool.redo")} disabled={!d.redo.length} onClick={() => c.cmd(c.game.redoDesign(), "click")}><I.redo /></button>
            {ui.areaSel.length > 0 && bpOk && (
              <>
                <span className="sep" />
                <input value={bpName} onChange={(e) => setBpName(e.target.value)} placeholder={t("build.bp_name")} style={{ width: 130, height: 28, background: "#0d0b08", border: "1px solid var(--line)", color: "var(--text)", borderRadius: 3, padding: "0 8px" }} onKeyDown={(e) => e.stopPropagation()} />
                <button className="tool on" data-tut="tool-blueprint" onClick={() => { if (c.cmd(c.game.saveBlueprint(bpName || "CPU-S" + (s.blueprints.list.length + 1), ui.areaSel), "phaseComplete")) { setBpName(""); ui.areaSel = []; ui.trayTab = "blueprints"; } }}><I.blueprint /> {t("build.bp_save", { n: ui.areaSel.length })}</button>
              </>
            )}
            <span className="grow" />
            {preview && <span style={{ fontSize: 11, color: preview.canAfford ? "var(--dim)" : "var(--red)", marginRight: 8 }}>{t("apply.total")}: <b style={{ color: preview.canAfford ? "var(--amber-soft)" : "var(--red)" }}>{fmtCash(preview.total, lang)}</b></span>}
            <button className="btn sm ghost" onClick={() => { c.cmd(c.game.cancelDesign(), "remove"); c.setTool("select"); }}>{t("build.cancel")}</button>
            <button className="btn primary" data-tut={"tool-apply" + (drafted.has("ventilation-fan") ? " tool-apply-fan" : "")} disabled={!dirty} onClick={() => { ui.applyOpen = true; c.notify(); }}>{t("build.apply")}</button>
          </>
        ) : (
          <>
            <span className="grow" />
            <button className="btn cyan" data-tut="enter-design" onClick={() => c.enterBuild()}><I.build size={16} /> {t("build.enter")}</button>
          </>
        )}
      </div>
      <div className={"tray-body " + ui.trayTab}>
        {ui.trayTab === "catalog" && (
          <>
            <div className="cats">
              {CATS.map((k) => <button key={k} className={ui.catFilter === k ? "on" : ""} onClick={() => { ui.catFilter = k; c.notify(); }}>{t("cat." + k)}</button>)}
            </div>
            {MODULES.filter((m) => ui.catFilter === "all" || m.category === ui.catFilter).map((m) => {
              const unlocked = c.game.isModuleUnlocked(m.id);
              const owned = inv.filter((i) => i.defId === m.id && !usedInv.has(i.uid)).length;
              const afford = s.economy.cash - m.cost >= -4000;
              const stat = m.computeFlops ? fmtFlops(m.computeFlops) : m.memoryBytes ? m.memoryBytes + " B" : m.supplyW ? "+" + fmtW(m.supplyW) : m.extractionW ? "+" + fmtW(m.extractionW) : m.fanStrength ? "↯ " + m.fanRange : "";
              return (
                <div key={m.id} data-tut={"catalog-" + m.id + (m.id === nextCore ? " catalog-next" : "")} className={"card" + (ui.placeDef === m.id && !ui.placeInv ? " on" : "") + (unlocked ? "" : " locked")}
                  title={t("modd." + m.id)}
                  onClick={() => unlocked && c.pickModule(m.id)}>
                  {owned > 0 && <span className="badge">{owned}</span>}
                  <div className="thumb"><Thumb src={thumbs[m.id]} /></div>
                  <div className="info">
                    <div className="nm">{modName(m.id)}</div>
                    {unlocked ? <div className="meta"><span className={"price" + (afford ? "" : " no")}>{fmtCash(m.cost, lang)}</span><span className="st">{stat}</span></div>
                      : <div className="lockline"><I.lock /> {resName(m.unlock!)}</div>}
                  </div>
                </div>
              );
            })}
          </>
        )}
        {ui.trayTab === "inventory" && (
          inv.length === 0 ? <div className="empty">{t("build.empty_inventory")}</div> :
            inv.map((it) => {
              const used = usedInv.has(it.uid);
              const def = MODULE_MAP[it.defId];
              const q = (it.bin.compute + it.bin.efficiency + it.bin.thermal + it.bin.stability) / 4;
              return (
                <div key={it.uid} className={"card" + (ui.placeInv === it.uid ? " on" : "") + (used ? " locked" : "")} onClick={() => !used && c.pickModule(it.defId, it.uid)}>
                  <div className="thumb"><Thumb src={thumbs[it.defId]} /></div>
                  <div className="nm">{modName(it.defId)}</div>
                  <div className="meta"><span style={{ color: q >= 1 ? "var(--green)" : "var(--orange)" }}>bin {(q * 100).toFixed(0)}%</span>
                    <button className="btn sm ghost" style={{ height: 20, padding: "0 6px" }} onClick={(e) => { e.stopPropagation(); c.cmd(c.game.sellInventory(it.uid), "cash"); }}>{t("common.sell")} {fmtCash(def.cost * 0.6, lang)}</button>
                  </div>
                </div>
              );
            })
        )}
        {ui.trayTab === "blueprints" && (
          !bpOk ? <div className="empty"><I.lock /> {t("build.blueprints_locked")}</div> :
            s.blueprints.list.length === 0 ? <div className="empty">{t("build.empty_blueprints")}</div> :
              s.blueprints.list.map((bp) => (
                <div key={bp.id} className={"card" + (ui.stampBp === bp.id ? " on" : "")} style={{ width: 170 }} onClick={() => c.pickBlueprint(bp.id)}>
                  <div className="thumb"><BlueprintMini bp={bp} /></div>
                  <div className="nm">{bp.name} <span style={{ color: "var(--faint)", fontSize: 9 }}>v{bp.version}</span></div>
                  <div className="meta"><span className="price">{fmtCash(bp.cost, lang)}</span><span>{fmtFlops(bp.flops)}</span></div>
                  <div className="size">{bp.modules.length} mod · {bp.w}×{bp.h} · {fmtW(bp.powerW)}
                    <button className="btn sm ghost" style={{ height: 18, padding: "0 5px", marginLeft: 6 }} onClick={(e) => { e.stopPropagation(); c.cmd(c.game.deleteBlueprint(bp.id), "remove"); }}>✕</button>
                  </div>
                </div>
              ))
        )}
      </div>
    </div>
  );
}


export function BlueprintMini({ bp }: { bp: { w: number; h: number; modules: { defId: string; dx: number; dy: number; rot: number }[]; routes: { kind: string; path: { x: number; y: number }[] }[] } }) {
  const thumbs = useThumbs();
  const s = Math.min(146 / bp.w, 54 / bp.h, 24);
  return (
    <svg width={bp.w * s} height={bp.h * s} viewBox={`0 0 ${bp.w * s} ${bp.h * s}`}>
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
