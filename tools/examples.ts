// Runs every wiki example until it settles and checks that it still shows what its text says: npx tsx tools/examples.ts
import { ALL_PAGE_EXAMPLES, buildExample, EXAMPLES, readExample, SETTLE, type Example, type ExampleId, type Reading } from "../src/app/examples";
import { EXAMPLE_TEXT } from "../src/i18n/examples";
import { wikiPages } from "../src/i18n/wiki";
import { eraById, ERAS } from "../src/sim/content";

const R: Record<string, Record<string, Reading>> = {};
for (const id of Object.keys(EXAMPLES) as ExampleId[]) {
  R[id] = {};
  for (const v of Object.keys((EXAMPLES[id] as Example).variants)) {
    const g = buildExample(id, v);
    g.step(SETTLE);
    const r = (R[id][v] = readExample(g));
    console.log(`${id}/${v}`.padEnd(24), r.blocked ? "STOPPED " + r.blocked : r.output.toFixed(0).padStart(5) + " FLOPS", ` wait ${(r.waiting * 100).toFixed(0)}%  tubes ${r.temp.toFixed(1)}  room ${r.room.toFixed(1)}  ${(r.power / 1000).toFixed(1)}/${r.supply / 1000} kW  mem ${r.memory}  bw ${r.bandwidth}  ${r.latency} us  err ${(r.errors * 100).toFixed(1)}%  bonus ${(r.bonus * 100).toFixed(0)}%  res ${r.research.toFixed(0)}  trips ${g.state.stats.shutdowns}  clusters ${g.state.facility.clusters.filter((c) => c.valid).length}`);
  }
}
let bad = 0;
const check = (what: string, ok: boolean) => { if (!ok) { bad++; console.log("FAILED: " + what); } };
const out = (id: string, v: string) => (R[id][v].blocked ? 0 : R[id][v].output);
check("feed: only connected machines run", out("feed", "apart") === 0 && out("feed", "touching") > 400 && Math.abs(out("feed", "cable") - out("feed", "touching")) < 1);
check("power: second feed beats eco beats shortage", out("power", "two") > out("power", "eco") && out("power", "eco") > out("power", "one") * 0.98);
check("panel bridges the gap", out("panel", "without") === 0 && out("panel", "with") > 400);
check("relay: fine at 8 digits, 35% at 10", out("relay", "simple") > 460 && out("relay", "precise") < out("relay", "simple") * 0.4 && out("precision", "without") > out("precision", "with") * 2);
check("bank: neighbours heat each other, fans fix it", R.bank.two.temp > R.bank.one.temp && R.bank.cooled.temp < R.bank.one.temp);
check("multiplier wins on parallel", out("multiplier", "multiplier") > out("multiplier", "bank") * 2 && R.multiplier.multiplier.bonus > R.multiplier.bank.bonus);
check("no control, no output", out("control", "without") === 0 && out("control", "with") > 400);
check("stored program raises serial", R.serial.stored.bonus > R.serial.conductor.bonus);
check("table is too small for large work", out("table", "large") < out("table", "small") * 0.3);
check("distance costs output", out("distance", "far") < out("distance", "near") * 0.7);
check("mercury beats table", out("memory", "mercury") > out("memory", "table") * 5);
check("williams beats mercury", out("bandwidth", "williams") > out("bandwidth", "mercury") * 2);
check("io needs a reader", out("cards", "without") === 0 && out("cards", "with") > 400);
check("fans: pointing away does nothing, more fans cool more", Math.abs(R.fan.away.temp - R.fan.none.temp) < 4 && R.fan.toward.temp < R.fan.none.temp - 8 && R.fan.four.temp < R.fan.toward.temp - 8);
check("air: both are needed", R.air.both.temp < 55 && R.air.fans.temp > R.air.both.temp + 10 && R.air.handler.temp > R.air.both.temp + 10 && R.air.fans.room > 35 && R.air.handler.room < 25);
check("cluster: gap leaves the bank out, cable joins it", out("cluster", "gap") < out("cluster", "touching") * 0.6 && out("cluster", "cable") > out("cluster", "gap") * 1.4 && out("cluster", "two") > out("cluster", "gap") * 1.8);
check("overclock ladder", out("overclock", "eco") < out("overclock", "balanced") && out("overclock", "balanced") < out("overclock", "boost") && R.overclock.eco.temp < R.overclock.boost.temp);
check("voltage steadies a high clock", R.stability.low.errors > 0.1 && R.stability.high.errors < 0.03 && out("stability", "high") > out("stability", "low"));
check("research takes its share", out("research", "on") < out("research", "off") * 0.7 && R.research.on.research > 100);
check("memory helps more than a second bank", out("balance", "memory") > out("balance", "bank") * 1.5);
check("phases differ", out("phases", "second") < out("phases", "first") * 0.4);
for (const lang of ["en", "ro"] as const) for (const id of Object.keys(EXAMPLES)) { const x = EXAMPLE_TEXT[lang][id as ExampleId]; check(`${lang} text for ${id}`, !!x?.text && Object.keys((EXAMPLES[id as ExampleId] as Example).variants).every((v) => (x.cases as Record<string, string>)[v])); }
check("reels: the second fills the gap, an apart one brings nothing", out("reels", "one") < out("reels", "two") * 0.9 && out("reels", "far") === 0 && R.reels.two.waiting < 0.02);
check("channels: Boost gains little on one, a lot on two", out("channels", "boost") < out("channels", "balanced") * 1.06 && out("channels", "second") > out("channels", "boost") * 1.08 && R.channels.second.waiting < 0.02);
check("drum bridges a rewind", out("drum", "with") > out("drum", "without") * 1.1 && R.drum.with.waiting < 0.02);
check("only the disk reads in any order", out("order", "disk") > out("order", "tape") * 5);
check("chilled air keeps germanium going", R.chilled.with.temp < R.chilled.without.temp - 10 && out("chilled", "with") > out("chilled", "without") * 1.1);
check("pieces: a few cuts are best", out("pieces", "three") > out("pieces", "whole") * 1.5 && out("pieces", "three") > out("pieces", "twelve") * 1.3 && R.pieces.twelve.valid > R.pieces.three.valid);
check("correcting: only long circuits gain", out("correcting", "short") > out("correcting", "shortfix") * 1.2 && out("correcting", "longfix") > out("correcting", "long") * 3);
check("shaking: distance or a shield", R.shaking.near.memory_us < R.shaking.far.memory_us * 0.7 && R.shaking.shield.memory_us > R.shaking.far.memory_us * 0.95);
check("island: the fewer switches, the faster", out("island", "one") > out("island", "two") * 1.1 && out("island", "two") > out("island", "none") * 1.1 && R.island.one.pace > R.island.none.pace);
check("last: three are faster than three and a slow one", out("last", "three") > out("last", "mixed") * 1.5 && out("last", "same") > out("last", "three") * 1.1);
check("light: the second island pays off only with short ways", out("light", "light") > out("light", "copper") * 1.12 && out("light", "copper") > out("light", "single"));
check("coolant: cooling one of two changes little", out("coolant", "both") > out("coolant", "half") * 1.1 && R.coolant.none.temp > R.coolant.both.temp + 6 && R.coolant.half.pace < R.coolant.both.pace);
check("zones: one is all or nothing, two leave half", out("failure", "dark") === 0 && out("failure", "halfdark") > out("failure", "twin") * 0.4 && R.failure.single.reserve === 0 && R.failure.twin.reserve > 0.45);
check("cold air keeps racks on Boost going", out("coldair", "cooler") > out("coldair", "none") * 1.05 && out("coldair", "aisle") > out("coldair", "none") * 1.05 && R.coldair.none.temp > R.coldair.cooler.temp + 6);
check("cache: in the socket it answers, beside it does nothing", out("closeby", "cache") > out("closeby", "empty") * 1.6 && Math.abs(out("closeby", "beside") - out("closeby", "empty")) < out("closeby", "empty") * 0.03);
check("socket: plans want the coprocessor", out("slot", "math") > out("slot", "cache") * 1.4 && out("slot", "math") > out("slot", "empty") * 1.6);
check("risc without a cache is hardly worth it", out("chipset", "bare") < out("chipset", "cisc") * 1.6 && out("chipset", "risc") > out("chipset", "bare") * 2);
check("taking turns empties the cache", R.turns.two.hits < R.turns.one.hits - 0.1 && out("turns", "two") < out("turns", "one") * 0.92);
check("boost needs a cache", out("boosted", "boost") < out("boosted", "balanced") * 1.18 && out("boosted", "cached") > out("boosted", "boost") * 1.5);
check("fourteen digits need chips only", out("chips", "chips") > out("chips", "cards") * 5 && out("chips", "mixed") < out("chips", "chips"));
for (const [era, p, { id, at }] of ALL_PAGE_EXAMPLES) check(`page ${p} (${era})`, wikiPages(eraById(era)).includes(p) && (!at || at in (EXAMPLES[id] as Example).variants));
for (const e of ERAS) console.log(e.id, "pages without an example:", wikiPages(e).filter((p) => !ALL_PAGE_EXAMPLES.some(([era, q]) => era === e.id && q === p)).join(", "));
console.log(bad ? `${bad} failed` : "all examples show what they say");
process.exitCode = bad ? 1 : 0;
