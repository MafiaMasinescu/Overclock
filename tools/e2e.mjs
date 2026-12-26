// Functional browser checks: node tools/e2e.mjs <outDir>
import { chromium } from "playwright";

const out = process.argv[2];
const browser = await chromium.launch({ args: [`--use-angle=${process.env.ANGLE ?? "swiftshader"}`, "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(`http://localhost:${process.env.PORT ?? 5199}/`);
await page.waitForTimeout(800);
await page.click("text=New game");
await page.waitForTimeout(500);
const res = await page.evaluate(async () => {
  const c = window.__overclock, g = c.game, r = {};
  r.lockedAtStart = ["control", "telemetry", "operations", "research", "museum", "heat"].every((f) => !c.has(f));
  g.skipTutorial(); c.handleEvents();
  r.openAfterSkip = ["control", "telemetry", "operations", "research", "museum", "heat"].every((f) => c.has(f));
  g.acceptTask("task-weather-pilot"); g.step(3000); c.handleEvents();
  r.tick = c.state.tick; r.cash = c.state.economy.cash;
  const raw = await c.exportSave();
  // corrupt
  const env = JSON.parse(raw); env.payload = env.payload.replace('"tick":', '"tick":1'); r.corrupt = await c.loadRaw(JSON.stringify(env));
  // roundtrip
  g.step(50);
  r.load = await c.loadRaw(raw);
  r.tickAfter = c.state.tick; r.cashAfter = c.state.economy.cash;
  // determinism: step both a fresh load and a second load the same number of ticks
  c.game.step(500); const a = JSON.stringify(c.state.facility.temps.slice(0, 50)) + c.state.economy.cash;
  await c.loadRaw(raw); c.game.step(500); const b = JSON.stringify(c.state.facility.temps.slice(0, 50)) + c.state.economy.cash;
  r.deterministic = a === b;
  // v0 migration demo: drop schemaVersion and task weights, re-checksum
  const p = JSON.parse(JSON.parse(raw).payload);
  delete p.schemaVersion; delete p.localStats; for (const t of p.gameState.tasks.instances) delete t.weight;
  const text = JSON.stringify(p);
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const sum = [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
  r.migrate = await c.loadRaw(JSON.stringify({ format: "overclock-save", compression: "none", checksumAlgorithm: "sha-256", checksum: sum, payload: text }));
  r.migratedWeight = c.state.tasks.instances.every((t) => typeof t.weight === "number");
  // a save from before the new opening keeps its place in the tutorial
  const old = JSON.parse(JSON.parse(raw).payload);
  old.schemaVersion = 1; old.gameState.tutorial = { step: 9, done: false, skipped: false, mode: "simple", stepStartedTick: 0 };
  old.gameState.prologue = { phase: "done", computers: 5, verifiers: 3, calculators: true, computed: 0, verified: 60, errors: 4, target: 60, elapsed: 900, deadline: 1500, reworked: 4 };
  const text1 = JSON.stringify(old), sum1 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text1)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  r.oldSave = await c.loadRaw(JSON.stringify({ format: "overclock-save", compression: "none", checksumAlgorithm: "sha-256", checksum: sum1, payload: text1 }));
  r.oldSaveStep = c.state.tutorial.step === 7 && c.state.prologue.phase === "done" && Array.isArray(c.state.prologue.rows);
  // a finished tube era from version 0.3 loads and can go on into 1949
  const pack = async (payload) => { const text = JSON.stringify(payload), sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((x) => x.toString(16).padStart(2, "0")).join(""); return JSON.stringify({ format: "overclock-save", compression: "none", checksumAlgorithm: "sha-256", checksum: sum, payload: text }); };
  const past = JSON.parse(JSON.parse(raw).payload), pg = past.gameState;
  delete pg.library; for (const k of ["era", "eraTick", "repBase"]) delete pg.campaign[k]; for (const k of Object.keys(pg.research.status)) if (k.startsWith("sol-")) delete pg.research.status[k];
  pg.campaign.revealed = true; pg.museum = [];
  r.oldEnding = await c.loadRaw(await pack(past)); r.wayOn = c.state.campaign.era === "tube" && c.state.campaign.revealed;
  c.nextEra(); r.in1949 = c.state.campaign.era === "transistor" && c.state.campaign.year === 1949 && c.game.researchStatus("sol-tape") === "available" && Object.keys(c.state.facility.live.modules).length > 0;
  // programs survive a round trip
  c.game.debug("cash add 9000"); c.game.enterDesign(); c.game.placeModule("magnetic-drum", 5, 4, 0); c.game.applyDesign(); c.game.step(80); c.game.acceptTask("job-bakery"); c.game.step(20);
  const lib = JSON.stringify(c.state.library); r.program = lib.includes("sum"); r.loadSolid = await c.loadRaw(await c.exportSave()); r.sameLibrary = JSON.stringify(c.state.library) === lib;
  await c.loadRaw(raw);
  // manual + autosave slots
  await c.save("manual"); r.manualLoad = await c.loadSlot("manual");
  // contracts run where the player says, and by default where they fit best
  const G = c.game.constructor;
  const h = new G(); h.skipTutorial(); h.debug("cash add 90000"); h.debug("research all"); h.enterDesign();
  h.placeModule("mains-feed", 12, 1, 0); h.placeModule("master-programmer", 14, 1, 0); h.placeModule("tube-multiplier", 15, 1, 0); h.placeModule("mercury-delay-line", 15, 3, 0); h.applyDesign(); h.step(100);
  const [small, large] = h.state.facility.clusters.filter((x) => x.valid).sort((a, b) => a.available - b.available);
  r.fitsLargest = h.predictTask("task-weather-pilot").cluster.id === large.id;
  h.acceptTask("task-weather-pilot", small.id); r.acceptedOnChosen = h.state.tasks.instances[0].clusterId === small.id;
  // the tutorial's contract cannot be lost, however long nobody helps
  const q = new G(); q.state.prologue.phase = "done"; q.enterDesign();
  for (const [d, x] of [["mains-feed", 2], ["master-programmer", 4], ["tube-accumulator", 5], ["function-table", 7]]) q.placeModule(d, x, 6, 0);
  q.applyDesign(); q.step(200); q.acceptTask("task-weather-pilot"); q.step(9000);
  r.neverFails = q.state.tasks.instances[0].status !== "failed" && q.abandonTask(q.state.tasks.instances[0].id).ok === false;
  c.updateSettings({ lang: "ro" }); c.ui.workspace = "operations"; c.notify();
  return r;
});
console.log(JSON.stringify(res, null, 1));
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/20-ro-operations-1366.png` });
await page.evaluate(() => { const c = window.__overclock; c.ui.workspace = "overview"; c.notify(); });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/21-ro-overview-1366.png` });
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/22-1280.png` });
// the hall: always fits, never moves, zooms towards the pointer
const hall = () => page.evaluate(() => { const v = window.__view, r = document.querySelector(".canvas-host").getBoundingClientRect(), a = v.tileToPage(0, 0), b = v.tileToPage(23, 15); return { a, b, fits: a.x > r.left && a.y > r.top && b.x < r.right && b.y < r.bottom, zoomed: v.zoomed }; });
const near = (p, q) => Math.hypot(p.a.x - q.a.x, p.a.y - q.a.y) < 1 && Math.hypot(p.b.x - q.b.x, p.b.y - q.b.y) < 1;
const h0 = await hall();
const cx = (h0.a.x + h0.b.x) / 2 + 60, cy = (h0.a.y + h0.b.y) / 2 + 40;
for (const button of ["left", "middle", "right"]) { await page.mouse.move(cx, cy); await page.mouse.down({ button }); await page.mouse.move(cx + 120, cy + 80, { steps: 4 }); await page.mouse.up({ button }); }
for (const k of ["ArrowLeft", "ArrowDown"]) await page.keyboard.press(k);
await page.waitForTimeout(500);
const h1 = await hall();
await page.mouse.move(cx, cy); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
await page.waitForTimeout(700); const h2 = await hall();
for (let i = 0; i < 25; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(20); }
await page.waitForTimeout(900); const h3 = await hall();
console.log("hall", JSON.stringify({ fits: h0.fits, stays: near(h0, h1), zoomsIn: h2.zoomed, backToFit: !h3.zoomed && near(h0, h3) }));
// keyboard shortcuts smoke
await page.keyboard.press("r"); await page.waitForTimeout(300);
await page.keyboard.press("Escape"); await page.keyboard.press("b"); await page.waitForTimeout(300);
await page.keyboard.press("h"); await page.keyboard.press("d"); await page.keyboard.press(" ");
await page.waitForTimeout(500);
const ks = await page.evaluate(() => { const c = window.__overclock; return { ws: c.ui.workspace, design: !!c.state.design, heat: c.ui.heatmap, paused: c.paused }; });
console.log("keys", JSON.stringify(ks));
console.log(errors.join("\n") || "no errors");
await browser.close();
