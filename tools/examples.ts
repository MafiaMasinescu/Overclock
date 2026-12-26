// Runs every wiki example until it settles and checks that it still shows what its text says: npx tsx tools/examples.ts
import { buildExample, EXAMPLES, PAGE_EXAMPLE, readExample, SETTLE, type Example, type ExampleId, type Reading } from "../src/app/examples";
import { EXAMPLE_TEXT } from "../src/i18n/examples";
import { WIKI_PAGES } from "../src/i18n/wiki";

const R: Record<string, Record<string, Reading>> = {};
for (const id of Object.keys(EXAMPLES) as ExampleId[]) {
  R[id] = {};
  for (const v of Object.keys((EXAMPLES[id] as Example).variants)) {
    const g = buildExample(id, v);
    g.step(SETTLE);
    const r = (R[id][v] = readExample(g, (EXAMPLES[id] as Example).probe));
    console.log(`${id}/${v}`.padEnd(24), r.blocked ? "STOPPED " + r.blocked : r.output.toFixed(0).padStart(5) + " FLOPS", ` tubes ${r.temp.toFixed(1)}  room ${r.room.toFixed(1)}  ${(r.power / 1000).toFixed(1)}/${r.supply / 1000} kW  mem ${r.memory}  bw ${r.bandwidth}  ${r.latency} us  err ${(r.errors * 100).toFixed(1)}%  bonus ${(r.bonus * 100).toFixed(0)}%  res ${r.research.toFixed(0)}  trips ${g.state.stats.shutdowns}  clusters ${g.state.facility.clusters.filter((c) => c.valid).length}`);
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
check("no drum, no program", out("drum", "without") === 0 && out("drum", "with") > 900);
check("cards in good places pay off fourfold, core as well", out("program", "good") > out("program", "loose") * 3.8 && Math.abs(out("program", "core") - out("program", "good")) < 60 && R.program.loose.program === 0.25);
check("germanium suffers beside hot tubes", R.germanium.beside.temp >= 38 && R.germanium.wall.temp < 34 && R.germanium.apart.temp < 34 && out("germanium", "wall") > out("germanium", "beside"));
check("two boards beat two banks on a fraction of the power", out("swap", "boards") > out("swap", "tubes") && R.swap.boards.power < R.swap.tubes.power / 4);
check("no control, no output in 1950 either", out("sequencer", "without") === 0 && out("sequencer", "with") > 900);
check("tape needs a tape unit", out("tape", "without") === 0 && out("tape", "with") > 900);
check("a junction processor on Boost wants fans", R.junction.none.temp > R.junction.fans.temp + 6 && out("junction", "fans") > out("junction", "none"));
check("silicon stays cool enough on Boost", R.silicon.boost.temp < 75 && out("silicon", "boost") > out("silicon", "calm") * 1.15);
check("phases differ", out("phases", "second") < out("phases", "first") * 0.4);
for (const lang of ["en", "ro"] as const) for (const id of Object.keys(EXAMPLES)) { const x = EXAMPLE_TEXT[lang][id as ExampleId]; check(`${lang} text for ${id}`, !!x?.text && Object.keys((EXAMPLES[id as ExampleId] as Example).variants).every((v) => (x.cases as Record<string, string>)[v])); }
for (const p of Object.keys(PAGE_EXAMPLE)) { const { id, at } = PAGE_EXAMPLE[p]; check("page " + p, (WIKI_PAGES as string[]).includes(p) && (!at || at in (EXAMPLES[id] as Example).variants)); }
console.log("pages without an example:", WIKI_PAGES.filter((p) => !PAGE_EXAMPLE[p]).join(", "));
console.log(bad ? `${bad} failed` : "all examples show what they say");
process.exitCode = bad ? 1 : 0;
