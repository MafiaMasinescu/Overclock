import type React from "react";
import { t } from "../i18n";
import type { Workspace } from "../app/client";
import { I } from "./icons";
import { useClient } from "./hooks";

const ITEMS: { ws: Workspace; icon: keyof typeof I; label: string; key: string }[] = [
  { ws: "build", icon: "build", label: "rail.build", key: "B" },
  { ws: "operations", icon: "ops", label: "rail.operations", key: "O" },
  { ws: "research", icon: "research", label: "rail.research", key: "R" },
  { ws: "museum", icon: "museum", label: "rail.museum", key: "M" },
  { ws: "achievements", icon: "award", label: "rail.achievements", key: "" },
];

export function Rail() {
  const c = useClient();
  const s = c.state;
  const researchIdle = !s.research.active && Object.values(s.research.status).some((v) => v === "available") && s.prologue.phase === "done";
  const offers = s.tasks.offers.filter((id) => !c.game.taskLockReason(id)).length;
  const slotFree = c.game.activeTasks().length < s.tasks.slots && offers > 0;
  return (
    <nav className="rail">
      {ITEMS.map((it) => {
        const Icon = I[it.icon] as (p: { size?: number }) => React.ReactElement;
        return (
          <button key={it.ws} data-tut={"rail-" + it.ws} className={"item" + (c.ui.workspace === it.ws ? " on" : "")} onClick={() => (it.ws === "build" ? c.enterBuild() : c.setWorkspace(it.ws))}>
            {it.key && <span className="kbd">{it.key}</span>}
            {it.ws === "research" && researchIdle && <span className="dot" />}
            {it.ws === "operations" && slotFree && <span className="dot" style={{ background: "var(--cyan)", boxShadow: "0 0 8px var(--cyan)" }} />}
            <Icon size={22} />
            {t(it.label)}
          </button>
        );
      })}
      <div className="grow" />
      <button className={"item" + (c.ui.workspace === "settings" ? " on" : "")} onClick={() => c.setWorkspace("settings")}>
        <I.settings size={20} />
        {t("rail.settings")}
      </button>
    </nav>
  );
}
