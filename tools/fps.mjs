// How long a frame takes in the busiest hall of every era, at 4x speed: node tools/fps.mjs   (dev server running, PORT default 5210)
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--disable-frame-rate-limit", "--disable-gpu-vsync"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on("pageerror", (e) => console.log("error", e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5210}/`);
await p.waitForTimeout(900);
await p.click(".menu .btn.primary");
await p.waitForTimeout(500);
for (const id of ["y1948", "y1969", "y1988", "y2014", "y2040", "y2061"]) {
  await p.evaluate((id) => {
    const c = window.__overclock; c.jump(id); c.ui.consoleOpen = false;
    const g = c.game, s = g.state; for (const o of [...s.tasks.offers]) if (g.activeTasks().length < s.tasks.slots) g.acceptTask(o);
    c.setSpeed?.(4); c.notify();
  }, id);
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => new Promise((done) => {
    const at = []; const loop = (t) => { at.push(t); if (at.length < 400 && at[at.length - 1] - at[0] < 4000) requestAnimationFrame(loop); else { const d = at.slice(1).map((v, i) => v - at[i]).sort((x, y) => x - y); done({ n: d.length, mean: d.reduce((x, y) => x + y, 0) / d.length, p95: d[Math.floor(d.length * 0.95)], max: d[d.length - 1] }); } };
    requestAnimationFrame(loop);
  }));
  console.log(id, `mean ${r.mean.toFixed(1)} ms`, `95% under ${r.p95.toFixed(1)} ms`, `worst ${r.max.toFixed(1)} ms`, `(${r.n} frames)`, await p.evaluate(() => "speed " + window.__overclock.speed));
}
await b.close();
