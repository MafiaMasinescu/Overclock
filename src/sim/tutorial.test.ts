import { expect, it } from "vitest";
import { endPrologue } from "./prologue";
import { Game } from "./sim";
import { TUTORIAL } from "./tutorial";

it("steps finished by hand count while the clock stands still", () => {
  const g = new Game(), t = g.state.tutorial, at = () => TUTORIAL[t.step]?.id;
  const settle = () => { for (let i = 0; i < TUTORIAL.length; i++) g.settle(); };
  endPrologue(g, true);
  expect(at()).toBe("enter-build");
  g.enterDesign(); settle();
  for (const [def, x, y, rot] of g.era.starter) if (def !== "ventilation-fan") expect(g.placeModule(def, x, y, rot ?? 0).ok).toBe(true);
  while (g.autoRoute().ok);
  settle();
  expect(at()).toBe("apply");
  g.applyDesign(); settle();
  expect(at()).toBe("accept-project");
  g.acceptTask("task-weather-pilot");
  t.step = TUTORIAL.findIndex((s) => s.id === "install-fan"); settle();
  expect(at()).toBe("install-fan");
  g.enterDesign();
  expect(g.placeModule("ventilation-fan", 5, 8, 270).ok).toBe(true);
  settle();
  expect(at()).toBe("install-fan"); // still only a plan
  g.applyDesign(); settle();
  expect(at()).toBe("complete-project");
  expect(g.state.tick).toBe(0);
});
