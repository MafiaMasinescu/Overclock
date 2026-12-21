import { describe, expect, it } from 'vitest';
import { ro } from '../i18n/ro';
import {
  CH1_ENCYCLOPEDIA, CH2_ENCYCLOPEDIA, CH3_ENCYCLOPEDIA, CH4_ENCYCLOPEDIA, CH5_ENCYCLOPEDIA, CH6_ENCYCLOPEDIA,
  CH7_ENCYCLOPEDIA, CONTENT, EPILOG_ENCYCLOPEDIA, REQUIRED_KEYS, loadContent, requiredKeys, validateContent,
} from './index';
import type { Content } from './schema';

/** Deep, mutable copy of the real content for building broken fixtures. */
function clone(): { -readonly [K in keyof Content]: any[] } {
  return structuredClone(CONTENT) as never;
}

function expectError(c: ReturnType<typeof clone>, fragment: string) {
  const errors = validateContent(c as unknown as Content);
  expect(errors.some((e) => e.includes(fragment)), `expected "${fragment}" in:\n${errors.join('\n')}`).toBe(true);
}

describe('real content', () => {
  it('loads and validates', () => {
    expect(validateContent(CONTENT)).toEqual([]);
    expect(() => loadContent()).not.toThrow();
  });

  it('covers the whole campaign: 10 chapters, ~12 hours at 1x', () => {
    expect(CONTENT.chapters.map((c) => c.index)).toEqual([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const minutes = CONTENT.chapters.map((c) => c.targetMinutes);
    expect(minutes).toEqual([10, 45, 60, 75, 85, 90, 100, 130, 105, 20]);
    expect(minutes.reduce((a, b) => a + b, 0)).toBe(720);
  });

  it('lists the keys the content needs', () => {
    const keys = requiredKeys(CONTENT);
    expect(keys).toContain('era.ch0.g1.name');
    expect(keys).toContain('module.ch0.generator.desc');
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('has Romanian text for every content key', () => {
    expect(REQUIRED_KEYS.filter((key) => !(ro as Record<string, string>)[key])).toEqual([]);
  });

  it.each([
    ['ch1', CH1_ENCYCLOPEDIA], ['ch2', CH2_ENCYCLOPEDIA], ['ch3', CH3_ENCYCLOPEDIA], ['ch4', CH4_ENCYCLOPEDIA],
    ['ch5', CH5_ENCYCLOPEDIA], ['ch6', CH6_ENCYCLOPEDIA], ['ch7', CH7_ENCYCLOPEDIA], ['epilog', EPILOG_ENCYCLOPEDIA],
  ] as const)('has Romanian text for the %s encyclopedia', (_chapter, entries) => {
    const keys: string[] = entries.flatMap(({ titleKey, tooltipKey, bodyKey }) => [titleKey, tooltipKey, bodyKey]);
    expect(keys.filter((key) => !(ro as Record<string, string>)[key])).toEqual([]);
  });
});

describe('validator catches broken content', () => {
  it('duplicate ids', () => {
    const c = clone();
    c.modules.push({ ...c.modules[0] });
    expectError(c, 'duplicate module id');
  });

  it('unresolved references', () => {
    const c = clone();
    c.research[3].prerequisites = ['nope'];
    expectError(c, 'prerequisite nope does not exist');
    const d = clone();
    d.tasks[0].eraRange = { from: 'ch0-g1', to: 'ch9-g9' };
    expectError(d, 'era ch9-g9 does not exist');
    const e = clone();
    e.modules[5].unlockedBy = 'ghost';
    expectError(e, 'research ghost does not exist');
  });

  it('research cycles', () => {
    const c = clone();
    c.research[0].prerequisites = ['ch0-air-conditioning'];
    expectError(c, 'cycle');
  });

  it('era years: gap and overlap', () => {
    const gap = clone();
    gap.eras[3].startYear += 1;
    expectError(gap, 'gap between era');
    const overlap = clone();
    overlap.eras[3].startYear -= 1;
    expectError(overlap, 'overlaps');
    const frac = clone();
    frac.eras[3].startYear += 0.5;
    expectError(frac, 'years must be integers');
  });

  it('era pace does not fit target minutes', () => {
    const c = clone();
    c.eras[2].daysPerSecond *= 2;
    expectError(c, 'does not fit its years');
  });

  it('chapter generations', () => {
    const missing = clone();
    missing.chapters[1].generations.push('ch0-g99');
    expectError(missing, 'does not exist');
    const tooFew = clone();
    tooFew.chapters[1].generations = tooFew.chapters[1].generations.slice(0, 2);
    expectError(tooFew, 'generations (expected 3-5)');
    const minutes = clone();
    minutes.chapters[2].targetMinutes += 5;
    expectError(minutes, 'differs from the sum');
  });

  it('prolog stays off the calendar', () => {
    expect(CONTENT.eras.some((e) => e.chapter === -1)).toBe(false);
    expect(CONTENT.eras[0]?.startYear).toBe(1946);
    const c = clone();
    c.eras.unshift({ ...c.eras[0], id: 'prolog', chapter: -1, startYear: 1945, endYear: 1945 });
    expectError(c, 'off-calendar');
  });

  it('research evidence only from military tasks', () => {
    const c = clone();
    for (const t of c.tasks) if (t.grantsEvidence) t.military = true;
    expectError(c, 'cannot be obtained from any non-military task');
  });

  it('non-positive costs and times', () => {
    const c = clone();
    c.modules[0].cost = 0;
    c.research[0].timeSec = 0;
    c.research[1].costRD = -1;
    c.tasks[0].work = 0;
    c.events[0].weight = 0;
    expectError(c, 'module ch0-generator: cost must be positive');
    expectError(c, 'timeSec must be positive');
    expectError(c, 'costRD must be positive');
    expectError(c, 'work must be positive');
    expectError(c, 'weight must be positive');
  });

  it('module/research unlock mismatch and bad effect target', () => {
    const c = clone();
    c.research[3].effects = [];
    expectError(c, 'does not unlock it');
    const d = clone();
    d.research[0].effects = [{ type: 'modStat', target: 'ch0-missing', stat: 'heat', mul: 0.9 }];
    expectError(d, 'target module ch0-missing does not exist');
  });

  it('loadContent throws with all errors', () => {
    const c = clone();
    c.modules[0].cost = 0;
    c.tasks[0].work = 0;
    expect(() => loadContent(c as unknown as Content)).toThrow(/3 problems/);
  });

  it('rejects invalid meta-upgrade costs and duplicate challenge ids', () => {
    const upgrade = CONTENT.metaUpgrades![0]!;
    const challenge = CONTENT.challenges![0]!;
    expect(validateContent({
      ...CONTENT,
      metaUpgrades: [{ ...upgrade, costInsights: 0 }],
      challenges: [challenge, challenge],
    })).toEqual(expect.arrayContaining([
      `meta-upgrade ${upgrade.id}: costInsights must be a positive integer`,
      `duplicate challenge id: ${challenge.id}`,
    ]));
  });
});

function byId(list: any[], id: string): any {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`fixture has no ${id}`);
  return found;
}

describe('review: numbers must be finite and in domain', () => {
  const cases: Array<[string, (c: ReturnType<typeof clone>) => void, string]> = [
    ['task pay NaN', (c) => { c.tasks[0].pay = Number.NaN; }, 'pay must be a finite number'],
    ['stage work Infinity', (c) => { c.tasks[0].stages[0].work = Number.POSITIVE_INFINITY; }, 'stage load work must be a finite number'],
    ['reliability above 1', (c) => { c.modules[1].stats.reliability = 1.5; }, 'reliability must be between 0 and 1'],
    ['research successChance NaN', (c) => { c.research[0].successChance = Number.NaN; }, 'successChance must be in (0, 1]'],
    ['event cash amount NaN', (c) => { byId(c.events, 'ch0-census-advance').effects[0].amount = Number.NaN; }, 'cash amount must be a finite number'],
  ];

  it.each(cases)('rejects %s', (_name, mutate, fragment) => {
    const c = clone();
    mutate(c);
    expectError(c, fragment);
  });
});

describe('review: evidence, exclusive groups, chronology', () => {
  it('evidence must come from a civil task that starts no later than the research era', () => {
    // Both civil G1 sources of the tube log must be delayed to make the G1 research invalid.
    const late = clone();
    byId(late.tasks, 'ch0-insurance-actuarial-tables').eraRange = { from: 'ch0-g2', to: 'ch0-g2' };
    byId(late.tasks, 'ch0-mercury-drift-test').eraRange = { from: 'ch0-g2', to: 'ch0-g2' };
    expectError(late, 'only from later eras');

    byId(late.research, 'ch0-oxide-cathodes').era = 'ch0-g2';
    byId(late.research, 'ch0-williams-refresh-control').era = 'ch0-g2';
    const errors = validateContent(late as unknown as Content);
    expect(errors.filter((e) => e.includes('evidence'))).toEqual([]);
  });

  it('a node may not need two members of one exclusive group, even through a prerequisite', () => {
    const c = clone();
    byId(c.research, 'ch0-improved-vacuum').exclusiveGroup = 'core-or-tube';
    byId(c.research, 'ch0-relay-contact-tune').exclusiveGroup = 'core-or-tube';
    // Air conditioning needs the vacuum node through oxide cathodes, and the relay node directly.
    byId(c.research, 'ch0-oxide-cathodes').prerequisites = ['ch0-improved-vacuum'];
    byId(c.research, 'ch0-air-conditioning').prerequisites = ['ch0-oxide-cathodes', 'ch0-relay-contact-tune'];
    expectError(c, 'exclusive group core-or-tube');
  });

  it('one member of an exclusive group is fine', () => {
    const c = clone();
    byId(c.research, 'ch0-improved-vacuum').exclusiveGroup = 'core-or-tube';
    byId(c.research, 'ch0-oxide-cathodes').prerequisites = ['ch0-improved-vacuum'];
    byId(c.research, 'ch0-air-conditioning').prerequisites = ['ch0-oxide-cathodes'];
    const errors = validateContent(c as unknown as Content);
    expect(errors.filter((e) => e.includes('exclusive group'))).toEqual([]);
  });

  it('chapter generations must be in chronological order', () => {
    const c = clone();
    const ch1 = c.chapters.find((ch: { index: number }) => ch.index === 1);
    // Swap the first two generations in the list and their generationIndex, so only the order is wrong.
    const a = byId(c.eras, 'ch1-g1');
    const b = byId(c.eras, 'ch1-g2');
    [a.generationIndex, b.generationIndex] = [b.generationIndex, a.generationIndex];
    ch1.generations = ['ch1-g2', 'ch1-g1', ...ch1.generations.slice(2)];
    expectError(c, 'generations are not in chronological order');
    const errors = validateContent(c as unknown as Content);
    expect(errors.some((e) => e.includes('has generationIndex'))).toBe(false);
  });

  it('generationIndex must follow the generation list', () => {
    const c = clone();
    const ch2 = c.chapters.find((ch: { index: number }) => ch.index === 2);
    ch2.generations = [...ch2.generations].reverse();
    expectError(c, 'has generationIndex');
  });
});
