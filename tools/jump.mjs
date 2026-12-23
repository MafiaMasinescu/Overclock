// Pictures of the game at a developer jump: node tools/jump.mjs <jump> <outDir> [seconds] [page...]   (PORT default 5210)
import { chromium } from "playwright";
const [id, out, sec = "20", ...pages] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 1600), height: Number(process.env.H ?? 900) } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => ["error", "warning"].includes(m.type()) && errs.push(m.text()));
await p.goto(`http://localhost:${process.env.PORT ?? 5210}/`); await p.waitForTimeout(900);
await p.evaluate((l) => window.__overclock.updateSettings({ lang: l }), process.env.LANG_UI ?? "ro");
await p.click(".menu .btn.primary"); await p.waitForTimeout(500);
await p.evaluate(({ id, sec, setup }) => { const c = window.__overclock; c.jump(id); if (setup) new Function("c", "g", setup)(c, c.game); c.ui.consoleOpen = false; c.game.step(sec * 10); c.handleEvents(); c.ui.toasts = []; c.notify(); }, { id, sec: Number(sec), setup: process.env.SETUP });
await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/${id}.png` });
for (const w of pages) { await p.evaluate((w) => { const c = window.__overclock; if (w === "design") c.toggleDesign(); else if (w === "heat") c.toggleHeatmap(); else if (w.startsWith("wiki:")) c.openWiki(w.slice(5)); else c.setWorkspace(w); c.notify(); }, w); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${id}-${w.replace(/\W/g, "_")}.png` }); }
console.log("errors", errs.length ? errs.slice(0, 8) : "none"); await b.close();
