import { t } from "../i18n";
import { BenchWindow } from "./CanvasArea";
import { ControlPanel } from "./Control";
import { useClient } from "./hooks";
import { I } from "./icons";
import { InspectorPanel, TasksPanel, TelemetryPanel } from "./Panels";
import { Memo } from "./Tutorial";
import { Wire } from "./Wire";
import { DesignBill, Workshop } from "./Workshop";

/**
 * Everything that is not the machine hall lives here, so nothing ever sits on top of the grid.
 * Top: whatever wants an answer (telegram, benchmark, memo). Middle: work and panels, or the workshop
 * in Design Mode. Bottom: the one button that switches between the two.
 */
export function Dock() {
  const c = useClient();
  const s = c.state;
  if (s.prologue.phase !== "done") return <aside className="dock" />;
  const design = !!s.design && c.ui.workspace === "overview";
  return (
    <aside className={"dock" + (design ? " design" : "")}>
      <div className="dock-body">
        <Wire />
        <BenchWindow />
        <Memo />
        {c.has("tasks") && <TasksPanel slim={design} />}
        {design ? <Workshop /> : (
          <>
            {c.has("control") && <ControlPanel />}
            {c.has("telemetry") && <TelemetryPanel />}
            {c.has("inspector") && <InspectorPanel />}
          </>
        )}
      </div>
      {design ? <DesignBill /> : (
        <div className="dock-foot">
          <button className="btn cyan enter" data-tut="enter-design" onClick={() => c.toggleDesign()}><I.build size={18} />{t(s.design ? "desk.design_back" : "desk.design")}<kbd>B</kbd></button>
        </div>
      )}
    </aside>
  );
}
