// Clicks and types at random on every screen, changes eras in between, and reports whatever breaks: node tools/monkey.mjs <jump,jump,...> [seconds each] [seed]   (PORT default 5210)
import { chromium } from "playwright";
const [jumps = "y1948,y1969,y1988,y2014,y2040,y2061", sec = "16", seed = "1"] = process.argv.slice(2);
let r = Number(seed) * 7919 + 13;
const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; }, pick = (l) => l[Math.floor(rnd() * l.length)];
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const jump of jumps.split(",")) {
  const W = pick([1600, 1366]), H = W === 1600 ? 900 : 768, p = await b.newPage({ viewport: { width: W, height: H } }), errs = [], trail = [];
  p.on("pageerror", (e) => errs.push(`${e.message.slice(0, 200)}  after: ${trail.slice(-6).join(" | ")}\n      ${(e.stack ?? "").split("\n").slice(1, 7).map((l) => l.trim().replace(/http:\/\/[^/]+/, "").replace(/\?t=\d+/, "")).join("\n      ")}`));
  p.on("console", (m) => { if (m.type() === "error") errs.push(`${m.text().slice(0, 200)}  after: ${trail.slice(-4).join(" | ")}`); });
  p.on("dialog", (d) => d.dismiss());
  await p.goto(`http://localhost:${process.env.PORT ?? 5210}/`);
  await p.waitForTimeout(800);
  await p.evaluate((l) => window.__overclock.updateSettings({ lang: l }), pick(["ro", "en"]));
  await p.click(".menu .btn.primary");
  await p.waitForTimeout(400);
  await p.evaluate((j) => { const c = window.__overclock; c.jump(j); c.ui.consoleOpen = false; c.notify(); }, jump);
  let clicks = 0, blank = 0;
  const end = Date.now() + Number(sec) * 1000;
  while (Date.now() < end) {
    const dice = rnd();
    if (dice < 0.16) { const k = pick(["o", "b", "r", "m", "w", "h", "p", "Escape", " ", "1", "2", "4", "q", "e", "Enter", "Delete", "Control+z", "Control+c", "Control+v"]); trail.push("key " + k); await p.keyboard.press(k); }
    else if (dice < 0.36) { const x = 90 + rnd() * (W - 440), y = 90 + rnd() * (H - 130); trail.push(`hall ${x | 0},${y | 0}`); await p.mouse.move(x, y); if (rnd() < 0.25) { await p.mouse.down(); await p.mouse.move(x + rnd() * 160 - 80, y + rnd() * 160 - 80, { steps: 3 }); await p.mouse.up(); } else await p.mouse.click(x, y, { button: rnd() < 0.1 ? "right" : "left" }); }
    else {
      // anything one can press, except what leaves the page or opens a file
      const hit = await p.evaluate((q) => {
        const all = [...document.querySelectorAll("button, [role=radio], .wentry, .rnode, input[type=range]")].filter((e) => { const b = e.getBoundingClientRect(); return !e.disabled && b.width > 4 && b.height > 4 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth && !/fullscreen|ecran complet|import|export/i.test((e.title || "") + e.textContent); });
        const e = all[Math.floor(q * all.length)];
        if (!e) return null;
        const b = e.getBoundingClientRect(); return { x: b.left + b.width * 0.5, y: b.top + b.height * 0.5, name: (e.textContent || e.title || e.className).trim().slice(0, 26) };
      }, rnd());
      if (hit) { trail.push(hit.name); await p.mouse.click(hit.x, hit.y); clicks++; }
    }
    // the hall is rebuilt with every era while the one in the wiki lives on, which once left a black screen
    if (rnd() < 0.035) { const j = pick(["", "y1948", "y1969", "y1988", "y2014", "y2040", "y2061", "portal", "cavern"]); trail.push("to " + (j || "a new game")); await p.evaluate((j) => { const c = window.__overclock; if (j) c.jump(j); else c.newGame(); c.ui.consoleOpen = false; c.notify(); }, j); }
    if (rnd() < 0.2) await p.waitForTimeout(60);
    if (await p.evaluate(() => (document.querySelector("#root")?.children.length ?? 0) === 0)) { blank++; break; }
  }
  const at = await p.evaluate(() => { const s = window.__overclock?.state; return s ? `${s.campaign.era} ${s.campaign.year}, tick ${s.tick}, ${Object.keys(s.facility.live.modules).length} parts` : "no game"; });
  console.log(jump.padEnd(8), `${clicks} buttons`, at, blank ? "SCREEN WENT BLANK" : "", errs.length ? "\n  " + [...new Set(errs)].slice(0, 5).join("\n  ") : "no errors");
  await p.close();
}
await b.close();
