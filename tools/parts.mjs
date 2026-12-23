// Contact sheet of an era's parts: node tools/parts.mjs <era> <out.png>   (dev server running, PORT default 5210)
import { chromium } from "playwright";
const [era, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=d3d11"] });
const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
p.on("pageerror", (e) => console.log("error", e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5210}/`); await p.waitForTimeout(1200);
await p.evaluate(async (era) => {
  const art = await import("/src/render/art.ts"), c = await import("/src/sim/content.ts");
  document.body.innerHTML = ""; document.body.style.cssText = "background:#5d6462;overflow:auto;display:flex;flex-wrap:wrap;gap:6px;align-items:flex-end;padding:10px";
  for (const m of c.eraById(era).modules) { const cv = art.modulePicture(m.id), im = document.createElement("img"); im.src = cv.toDataURL(); im.style.width = cv.width * 0.95 + "px"; document.body.append(im); }
}, era);
await p.waitForTimeout(500); await p.screenshot({ path: out }); await b.close();
