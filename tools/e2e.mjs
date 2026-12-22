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
  g.skipTutorial(); c.handleEvents();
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
  // manual + autosave slots
  await c.save("manual"); r.manualLoad = await c.loadSlot("manual");
  c.updateSettings({ lang: "ro" }); c.ui.workspace = "operations"; c.notify();
  return r;
});
console.log(JSON.stringify(res, null, 1));
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/20-ro-operations-1366.png` });
await page.evaluate(() => { const c = window.__overclock; c.ui.workspace = "build"; c.notify(); });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/21-ro-build-1366.png` });
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/22-1280.png` });
// keyboard shortcuts smoke
await page.keyboard.press("r"); await page.waitForTimeout(300);
await page.keyboard.press("Escape"); await page.keyboard.press("b"); await page.waitForTimeout(300);
await page.keyboard.press("h"); await page.keyboard.press("d"); await page.keyboard.press(" ");
await page.waitForTimeout(500);
const ks = await page.evaluate(() => { const c = window.__overclock; return { ws: c.ui.workspace, design: !!c.state.design, heat: c.ui.heatmap, paused: c.paused }; });
console.log("keys", JSON.stringify(ks));
console.log(errors.join("\n") || "no errors");
await browser.close();
