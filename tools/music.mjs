// Measures the music of every era without playing it: node tools/music.mjs [outDir for WAV files]   (dev server running, PORT default 5210)
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
const out = process.argv[2], SEC = 36;
const b = await chromium.launch();
const p = await b.newPage();
p.on("pageerror", (e) => console.log("error", e.message));
await p.goto(`http://localhost:${process.env.PORT ?? 5210}/`);
await p.waitForTimeout(800);
for (const era of ["tube", "transistor", "personal", "datacentre", "training", "quantum"]) {
  const r = await p.evaluate(async ({ era, sec, keep }) => {
    const { renderTheme } = await import("/src/audio/audio.ts"), x = await renderTheme(era, sec), rate = 22050;
    let peak = 0, sum = 0, cross = 0;
    const from = 4 * rate, part = x.subarray(from, x.length - 2 * rate), windows = [];
    for (let i = 0; i < part.length; i++) { const v = Math.abs(part[i]); if (v > peak) peak = v; sum += v * v; if (i && part[i] >= 0 !== part[i - 1] >= 0) cross++; }
    for (let i = 0; i + rate <= part.length; i += rate) { let e = 0; for (let k = 0; k < rate; k++) e += part[i + k] ** 2; windows.push(10 * Math.log10(e / rate + 1e-12)); }
    return { peak, rms: 10 * Math.log10(sum / part.length), low: Math.min(...windows), high: Math.max(...windows), pitch: Math.round((cross / 2 / part.length) * rate), bad: part.some((v) => !Number.isFinite(v)), pcm: keep ? Array.from(x, (v) => Math.round(Math.max(-1, Math.min(1, v * 1.6)) * 32767)) : null };
  }, { era, sec: SEC, keep: !!out });
  console.log(era.padEnd(11), `loudness ${r.rms.toFixed(1)} dB`, `quietest/loudest second ${r.low.toFixed(1)}/${r.high.toFixed(1)}`, `peak ${r.peak.toFixed(2)}`, `mean pitch ~${r.pitch} Hz`, r.bad ? "BROKEN" : "");
  if (out) {
    const data = Buffer.from(Int16Array.from(r.pcm).buffer), h = Buffer.alloc(44);
    h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(22050, 24); h.writeUInt32LE(44100, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
    writeFileSync(`${out}/${era}.wav`, Buffer.concat([h, data]));
  }
}
await b.close();
