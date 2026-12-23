import { expect, it } from "vitest";
import { ACHIEVEMENTS, ERAS } from "../sim/content";
import { DIRECTIVE_RULES } from "../sim/incidents";
import { stepsOf } from "../sim/tutorial";
import { Game, newGameState } from "../sim/sim";
import { enAll, roAll } from "./strings";
import { wikiPages, wikiText, WIKI_NUMBERS } from "./wiki";

/** Every text an era can ask for, by its own ids. */
function keysOf(id: string): string[] {
  const era = ERAS.find((e) => e.id === id)!, steps = stepsOf(new Game(newGameState("texts", "Test", era)));
  return [
    "hdr.era_" + id,
    ...era.modules.flatMap((m) => ["mod." + m.id, "modd." + m.id, "today." + m.id, "todayd." + m.id]),
    ...era.tasks.flatMap((k) => ["task." + k.id, "taskd." + k.id, ...k.evidence.map((e) => "evidence." + e), ...k.phases.flatMap((p) => p.needs.flatMap((n) => ["blocked.needs-" + n, "warn.needs-" + n]))]),
    ...era.research.flatMap((r) => ["rs." + r.id, "rsd." + r.id, ...(r.feature ? ["feature." + r.feature] : [])]),
    ...era.benchmarks.flatMap((b) => ["bench." + b.id, "benchd." + b.id]),
    ...era.objectives.map((o) => "obj." + o.id),
    ...era.wires.flatMap((w) => ["wire." + w + ".title", "wire." + w + ".body"]),
    ...steps.flatMap((s) => ["tut." + s.id + ".s", "tut." + s.id + ".e"]),
  ];
}
const has = (all: Record<string, string>, key: string, era: string) => all[key + "@" + era] !== undefined || all[key] !== undefined;

it.each(ERAS.map((e) => e.id))("%s has every text in both languages", (id) => {
  const keys = keysOf(id);
  expect(keys.filter((k) => !has(enAll, k, id))).toEqual([]);
  expect(keys.filter((k) => !has(roAll, k, id))).toEqual([]);
});

it("awards and pager offers have names", () => {
  const keys = [...ACHIEVEMENTS.flatMap((a) => ["achn." + a, "achd." + a]), ...Object.keys(DIRECTIVE_RULES).flatMap((k) => ["wire." + k + ".title", "wire." + k + ".hint"])];
  expect(keys.filter((k) => !(k in enAll) || !(k in roAll))).toEqual([]);
});

it.each(ERAS.map((e) => e.id))("wiki of %s: every page has text, every link leads somewhere, every number is known", (id) => {
  const pages = wikiPages(ERAS.find((e) => e.id === id)!), wrong: string[] = [];
  for (const lang of ["en", "ro"] as const) for (const page of pages) {
    const text = wikiText(lang, page, id);
    if (!text) { wrong.push(`${lang} ${page}: no text`); continue; }
    for (const m of text.join(" ").matchAll(/\[\[([^\]|]+)/g)) if (!wikiText(lang, m[1], id)) wrong.push(`${lang} ${page} -> ${m[1]}`);
    for (const m of text.join(" ").matchAll(/\{(\w+)\}/g)) if (!(m[1] in WIKI_NUMBERS)) wrong.push(`${lang} ${page}: {${m[1]}}`);
  }
  expect(wrong).toEqual([]);
});
