import type React from "react";
import { t } from "../i18n";
import type { Workspace } from "../app/client";
import type { Feature } from "../app/unlocks";
import { I } from "./icons";
import { useClient } from "./hooks";

const ITEMS: { ws: Workspace; icon: keyof typeof I; key: string; need?: Feature }[] = [
  { ws: "overview", icon: "overview", key: "Esc" },
  { ws: "operations", icon: "ops", key: "O", need: "operations" },
  { ws: "research", icon: "research", key: "R", need: "research" },
  { ws: "programs", icon: "drum", key: "P", need: "programs" },
  { ws: "museum", icon: "museum", key: "M", need: "museum" },
  { ws: "achievements", icon: "award", key: "", need: "achievements" },
];

export function Rail() {
  const c = useClient();
  const s = c.state;
  const researchIdle = !s.research.active && Object.values(s.research.status).some((v) => v === "available");
  const offers = s.tasks.offers.filter((id) => !c.game.taskLockReason(id)).length;
  const slotFree = c.game.activeTasks().length < s.tasks.slots && offers > 0;
  const item = (ws: Workspace, icon: keyof typeof I, key: string, need?: Feature) => {
    const Icon = I[icon] as (p: { size?: number }) => React.ReactElement;
    const fresh = need && c.ui.fresh.includes(need);
    return (
      <button key={ws} data-tut={"rail-" + ws} className={"item" + (c.ui.workspace === ws ? " on" : "") + (fresh ? " fresh" : "")} onClick={() => c.setWorkspace(ws)}>
        {key && <span className="kbd">{key}</span>}
        {fresh ? <span className="newtag">{t("unlock.new")}</span> : ws === "research" && researchIdle ? <span className="dot" /> : ws === "operations" && slotFree ? <span className="dot cy" /> : null}
        <Icon size={22} />
        {t("rail." + ws)}
      </button>
    );
  };
  return (
    <nav className="rail">
      {ITEMS.filter((it) => !it.need || c.has(it.need)).map((it) => item(it.ws, it.icon, it.key, it.need))}
      <div className="grow" />
      {item("wiki", "wiki", "W")}
      {item("settings", "settings", "")}
    </nav>
  );
}
