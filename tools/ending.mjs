// Pictures of an era's ending as it plays: node tools/ending.mjs <jump> <outDir> [seconds...]
import { chromium } from "playwright";
const [id, out, ...at] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5210}/`);
await p.waitForTimeout(900);
await p.evaluate((l) => window.__overclock.updateSettings({ lang: l }), process.env.LANG_UI ?? "ro");
await p.click(".menu .btn.primary");
await p.waitForTimeout(400);
await p.evaluate((j) => { const c = window.__overclock; c.jump(j); c.ui.consoleOpen = false; c.game.step(1); c.debug("reveal"); c.ui.revealOpen = true; c.notify(); }, id);
let t = 0;
for (const s of at.map(Number)) { await p.waitForTimeout((s - t) * 1000); t = s; await p.screenshot({ path: `${out}/end-${s}.png` }); }
await p.evaluate(() => { const c = window.__overclock; c.ui.revealOpen = false; c.setWorkspace("museum"); });
await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/end-museum.png` });
console.log("errors", errs.length ? errs.slice(0, 5) : "none");
await b.close();
