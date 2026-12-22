import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await page.goto(`http://localhost:${process.env.PORT ?? 5199}/`);
await page.waitForTimeout(800);
const r = await page.evaluate(async () => {
  const a = window.__audio; a.init(); a.setVolumes({ master: 1, music: 1, ui: 1, machinery: 1, alerts: 1 });
  const cues = ["click","hover","place","remove","apply","reject","taskAccept","taskComplete","researchComplete","phaseComplete","warning","critical","shutdown","benchmarkStart","benchmarkPass","benchmarkFail","achievement","pulse","relay","boost","typewriter","transistorReveal","yearChange","cash"];
  for (const c of cues) { a.play(c); await new Promise((r) => setTimeout(r, 70)); }
  a.startMusic(); a.setMachinery(0.8, 0.6, 12); a.setEra("transistor");
  await new Promise((r) => setTimeout(r, 2500));
  a.stopMusic(); a.setMachinery(0, 0, 0);
  return { ready: a.ready };
});
console.log(JSON.stringify(r), errs.join("\n") || "no errors");
await browser.close();
