// Visual check harness: node tools/shot.mjs <outDir> [scenario...]
import { chromium } from "playwright";

const out = process.argv[2];
const wanted = process.argv.slice(3);
const W = Number(process.env.W ?? 1600), H = Number(process.env.H ?? 900);
const browser = await chromium.launch({ args: [`--use-angle=${process.env.ANGLE ?? "swiftshader"}`, "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + ": " + m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5199}/`);
await page.waitForTimeout(1200);
const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.png` }); console.log("saved", name); };
const run = (fn, arg) => page.evaluate(fn, arg);

const want = (n) => !wanted.length || wanted.includes(n);
if (want("title")) await shot("01-title");
await page.click("text=New game");
await page.waitForTimeout(800);
if (want("prologue")) {
  await run(() => { const g = window.__overclock.game; g.setPrologueAlloc(5, 3); g.buyCalculators(); g.startPrologue(); g.step(300); window.__overclock.notify(); });
  await page.waitForTimeout(600);
  await shot("02-prologue");
}
await run(() => { const c = window.__overclock, g = c.game; g.setPrologueAlloc(5, 3); g.startPrologue(); g.step(900); c.handleEvents(); c.notify(); });
await page.waitForTimeout(300);
await page.click("text=Build the machine");
await page.waitForTimeout(800);
if (want("build-empty")) await shot("03-build-empty");
await run(() => {
  const c = window.__overclock, g = c.game;
  g.enterDesign();
  g.placeModule("mains-feed", 2, 6, 0); g.placeModule("master-programmer", 4, 6, 0); g.placeModule("tube-accumulator", 5, 6, 0);
  g.placeModule("function-table", 7, 6, 0); g.placeModule("card-reader", 8, 6, 0); g.placeModule("ventilation-fan", 5, 8, 270);
  g.placeModule("tube-accumulator", 11, 4, 0); g.placeModule("mercury-delay-line", 11, 9, 0); g.placeModule("distribution-panel", 14, 6, 0);
  g.autoRoute(); g.autoRoute(); c.ui.tool = "place"; c.ui.placeDef = "ventilation-fan"; c.ui.rot = 270; c.notify();
});
await page.mouse.move(700, 470);
await page.waitForTimeout(600);
if (want("design")) await shot("04-design");
await run(() => {
  const c = window.__overclock, g = c.game;
  c.setTool("select"); g.applyDesign(); g.step(80); g.acceptTask("task-weather-pilot"); g.step(500);
  const cl = c.state.facility.clusters.find((x) => x.valid); g.setClusterProfile(cl.id, "boost"); g.step(700); c.handleEvents();
  c.select({ kind: "cluster", id: cl.id }); c.ui.tutorialHidden = true; c.notify();
});
await page.waitForTimeout(1500);
if (want("live")) await shot("05-live-boost");
await run(() => { const c = window.__overclock; c.ui.heatmap = true; c.notify(); });
await page.waitForTimeout(800);
if (want("heatmap")) await shot("06-heatmap");
await run(() => { const c = window.__overclock; c.ui.heatmap = false; c.game.triggerPulse(); c.handleEvents(); c.notify(); });
await page.waitForTimeout(700);
if (want("pulse")) await shot("07-pulse");
if (want("mid")) {
  await run(() => {
    const c = window.__overclock, g = c.game;
    c.state.economy.cash += 20000; c.state.research.rd += 300;
    g.enterDesign();
    g.placeModule("tube-accumulator", 5, 10, 0); g.placeModule("ventilation-fan", 7, 10, 180); g.placeModule("ventilation-fan", 7, 11, 180);
    g.autoRoute(); g.autoRoute(); g.applyDesign(); g.step(100);
    g.acceptTask("task-census"); g.acceptTask("task-wiring-study"); g.startResearch("res-modular-chassis", 0.3);
    g.step(900); c.handleEvents();
    const mod = Object.values(c.state.facility.live.modules).find((m) => m.defId === "tube-accumulator");
    c.select({ kind: "module", id: mod.id }); c.ui.workspace = "overview"; c.notify();
  });
  await page.waitForTimeout(1200);
  await shot("10-mid-tasks");
  await run(() => {
    const c = window.__overclock, g = c.game;
    const cl = c.state.facility.clusters.find((x) => x.valid);
    for (const t of g.activeTasks()) g.setTaskHold(t.id, true);
    g.startBenchmark("bench-sustained", cl.id); g.step(400); c.handleEvents(); c.select({ kind: "cluster", id: cl.id }); c.notify();
  });
  await page.waitForTimeout(1200);
  await shot("11-benchmark");
  await run(() => { const c = window.__overclock, g = c.game; g.step(900); c.handleEvents(); c.notify(); });
  await page.waitForTimeout(1500);
  await shot("12-bench-result");
  await run(() => { const c = window.__overclock; c.ui.benchView = null; c.game.enterDesign(); c.ui.areaSel = Object.keys(c.state.facility.live.modules).slice(0, 6); c.notify(); });
  await page.waitForTimeout(800);
  await shot("13-blueprint-select");
  await run(() => { const c = window.__overclock; c.game.cancelDesign(); c.ui.areaSel = []; c.notify(); });
}
for (const ws of ["operations", "research", "wiki", "museum", "achievements", "settings"]) {
  if (!want(ws)) continue;
  await run((w) => { const c = window.__overclock; c.ui.workspace = w; c.notify(); }, ws);
  await page.waitForTimeout(700);
  await shot("08-" + ws);
}
if (want("reveal")) {
  await run(() => { const c = window.__overclock; c.ui.workspace = "overview"; c.game.debug("reveal"); c.handleEvents(); c.notify(); });
  await page.waitForTimeout(9000);
  await shot("09-reveal");
}
console.log(errors.slice(0, 30).join("\n") || "no console errors");
await browser.close();
