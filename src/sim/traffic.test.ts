import { expect, it } from "vitest";
import { DATACENTRE_ERA } from "./eras/datacentre";
import { endPrologue } from "./prologue";
import { Game, newGameState } from "./sim";
import { cutZone, demandOf, usedZones, worstCase } from "./traffic";
import type { Rotation } from "./types";

type Part = [string, number, number, Rotation?];
/** A row of racks behind its own distributor. */
const row = (y: number, web: number, more: string[] = []): Part[] => [["ups", 1, y], ["rack-pdu", 3, y], ...["load-balancer", "gateway", "storage-array", ...Array<string>(web).fill("web-rack"), ...more].map((d, i): Part => [d, 4 + i, y])];
function hall(parts: Part[]) {
  const g = new Game(newGameState("traffic", "Test", DATACENTRE_ERA)), s = g.state;
  endPrologue(g, true);
  s.tutorial.done = true; s.economy.cash = 1e9; s.campaign.reputation = 99; s.tasks.completedDefs = ["task-first-pages"]; s.traffic.nextOutage = 1e9; s.incidents.nextTelegramTick = 1e9;
  for (const r of DATACENTRE_ERA.research) if (r.unlocksModules.length) s.research.status[r.id] = "completed";
  g.enterDesign();
  for (const [d, x, y, rot] of parts) { const p = g.placeModule(d, x, y, rot ?? 0); if (!p.ok) throw new Error(`${d} at ${x},${y}: ${p.reason}`); }
  while (g.autoRoute().ok);
  g.applyDesign();
  for (const m of Object.values(s.facility.live.modules)) m.bin = { compute: 1, efficiency: 1, thermal: 1, stability: 1 };
  g.step(150);
  return g;
}
const cool: Part[] = [["floor-cooler", 5, 2], ["floor-cooler", 8, 2], ["floor-cooler", 5, 8], ["floor-cooler", 8, 8]];

it("everything on one distributor goes dark together; two rows survive the loss of one", () => {
  const single = hall([...row(4, 4), ...cool]), double = hall([...row(4, 2), ...row(6, 2), ...cool]);
  expect(usedZones(single)).toHaveLength(1);
  expect(usedZones(double)).toHaveLength(2);
  const left = (g: Game) => worstCase(g, g.state.facility.clusters.find((c) => c.valid)!).left;
  expect(left(single)).toBe(0);
  expect(left(double)).toBeCloseTo(0.5, 5);
  for (const [g, alive] of [[single, false], [double, true]] as const) {
    cutZone(g, usedZones(g)[0], 0.1, 20, false);
    g.step(60);
    expect(g.state.facility.clusters.some((c) => c.valid && c.available > 0)).toBe(alive);
    g.step(400);
    expect(g.state.facility.clusters.some((c) => c.valid)).toBe(true);
  }
});

it("visitors come in waves, and unanswered ones cost money and good name", () => {
  const g = hall([...row(4, 2), ...cool]), d = DATACENTRE_ERA.tasks.find((t) => t.id === "task-search")!;
  let lo = Infinity, hi = 0;
  g.acceptTask("task-search");
  for (let i = 0; i < 1300; i++) { g.step(1); const v = demandOf(g, d); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  expect(hi).toBeCloseTo(d.slaFlops, -6);
  expect(lo).toBeLessThan(d.slaFlops * 0.6);
  const good = g.state.tasks.instances[0].earned;
  expect(good).toBeGreaterThan(d.windowPay * 1.9);
  const rep = g.state.campaign.reputation;
  cutZone(g, usedZones(g)[0], 0.1, 40, false); g.step(700);
  expect(g.state.campaign.reputation).toBeLessThan(rep + d.rep * 0.5);
});

it("batch work uses the quiet hours and gives way to visitors", () => {
  const g = hall([...row(4, 3), ...cool]);
  g.acceptTask("task-search"); g.acceptTask("task-film");
  const film = g.state.tasks.instances.find((t) => t.defId === "task-film")!, seen: [number, number][] = [];
  for (let i = 0; i < 1200; i++) { g.step(1); seen.push([g.state.traffic.demand, film.delivered]); }
  seen.sort((a, b) => a[0] - b[0]);
  const avg = (l: [number, number][]) => l.reduce((a, x) => a + x[1], 0) / l.length;
  expect(avg(seen.slice(0, 200))).toBeGreaterThan(avg(seen.slice(-200)) * 1.2);
  expect(g.state.traffic.smooth).toBeGreaterThan(0.98);
});
