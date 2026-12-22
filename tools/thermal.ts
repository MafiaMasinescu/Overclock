import { endPrologue } from "../src/sim/prologue";
import { Game } from "../src/sim/sim";
import { BALANCE } from "../src/sim/content";
if (process.env.HC) BALANCE.heatCoef = +process.env.HC; if (process.env.DF) BALANCE.diffusion = +process.env.DF; if (process.env.AR) BALANCE.ambientRecovery = +process.env.AR;
const args = process.argv.slice(2);
for (const scenario of ["balanced", "boost", "boost+fans", "2acc-balanced"]) {
  const g = new Game(); const s = g.state;
  endPrologue(g, true);
  g.enterDesign();
  g.placeModule("mains-feed", 2, 6, 0); g.placeModule("master-programmer", 4, 6, 0); g.placeModule("tube-accumulator", 5, 6, 0); g.placeModule("function-table", 7, 6, 0);
  if (scenario.includes("fans")) { g.placeModule("ventilation-fan", 5, 8, 270); g.placeModule("ventilation-fan", 6, 8, 270); }
  if (scenario.startsWith("2acc")) { g.placeModule("tube-accumulator", 8, 6, 0); }
  g.autoRoute(); g.autoRoute(); s.economy.cash = 1e6; g.applyDesign();
  g.step(100);
  g.acceptTask("task-weather-pilot");
  const c = s.facility.clusters[0];
  if (scenario.includes("boost")) g.setClusterProfile(c.id, "boost");
  const out: string[] = [];
  for (let i = 0; i < 6; i++) { g.step(300); const cl = s.facility.clusters[0]; const t = s.tasks.instances[0]; out.push(`${(s.tick/10).toFixed(0)}s T=${cl.maxTempC.toFixed(1)} th=${cl.thermalFactor.toFixed(2)} st=${cl.stabilityFactor.toFixed(3)} use=${t.delivered.toFixed(0)} room=${s.facility.roomTempC.toFixed(1)}`); }
  console.log(scenario, "\n  " + out.join("\n  "));
  const t = s.tasks.instances[0];
  console.log("  breakdown", JSON.stringify(t.breakdown?.factors));
}
