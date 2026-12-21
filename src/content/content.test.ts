import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent, requiredKeys, validateContent } from './index';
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
});

function byId(list: any[], id: string): any {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`fixture has no ${id}`);
  return found;
}

describe('review: numbers must be finite and in domain', () => {
  const cases: Array<[string, (c: ReturnType<typeof clone>) => void, string]> = [
    ['task pay NaN', (c) => { c.tasks[0].pay = Number.NaN; }, 'pay must be a finite number'],
    ['task researchData Infinity', (c) => { c.tasks[0].researchData = Number.POSITIVE_INFINITY; }, 'researchData must be a finite number'],
    ['task reputation NaN', (c) => { c.tasks[0].reputation = Number.NaN; }, 'reputation must be a finite number'],
    ['task work Infinity', (c) => { c.tasks[0].work = Number.POSITIVE_INFINITY; }, 'work must be a finite number'],
    ['task minCompute NaN', (c) => { c.tasks[0].minCompute = Number.NaN; }, 'minCompute must be a finite number'],
    ['task memory Infinity', (c) => { c.tasks[0].memory = Number.POSITIVE_INFINITY; }, 'memory must be a finite number'],
    ['task deadline Infinity', (c) => { c.tasks[0].deadlineSec = Number.POSITIVE_INFINITY; }, 'deadlineSec must be a finite number or null'],
    ['stage work Infinity', (c) => { c.tasks[0].stages[0].work = Number.POSITIVE_INFINITY; }, 'stage load work must be a finite number'],
    ['stage minCompute NaN', (c) => { c.tasks[0].stages[1].minCompute = Number.NaN; }, 'stage integrate minCompute must be a finite number'],
    ['stage memory Infinity', (c) => { c.tasks[0].stages[0].memory = Number.POSITIVE_INFINITY; }, 'stage load memory must be a finite number'],
    ['module cost Infinity', (c) => { c.modules[0].cost = Number.POSITIVE_INFINITY; }, 'cost must be a finite number'],
    ['module upkeep NaN', (c) => { c.modules[0].upkeepPerMin = Number.NaN; }, 'upkeepPerMin must be a finite number'],
    ['module size Infinity', (c) => { c.modules[0].size.w = Number.POSITIVE_INFINITY; }, 'size must be positive integers'],
    ['module stat Infinity', (c) => { c.modules[0].stats.heat = Number.POSITIVE_INFINITY; }, 'stat heat must be a non-negative number'],
    ['reliability above 1', (c) => { c.modules[1].stats.reliability = 1.5; }, 'reliability must be between 0 and 1'],
    ['reliability negative', (c) => { c.modules[1].stats.reliability = -0.1; }, 'reliability must be between 0 and 1'],
    ['reliability NaN', (c) => { c.modules[1].stats.reliability = Number.NaN; }, 'reliability must be between 0 and 1'],
    ['coolingRadius fractional', (c) => { c.modules[4].stats.coolingRadius = 1.5; }, 'coolingRadius must be an integer'],
    ['coolingRadius negative', (c) => { c.modules[4].stats.coolingRadius = -1; }, 'coolingRadius must be an integer'],
    ['coolingRadius Infinity', (c) => { c.modules[4].stats.coolingRadius = Number.POSITIVE_INFINITY; }, 'coolingRadius must be an integer'],
    ['research costRD Infinity', (c) => { c.research[0].costRD = Number.POSITIVE_INFINITY; }, 'costRD must be a finite number'],
    ['research costCash NaN', (c) => { c.research[1].costCash = Number.NaN; }, 'costCash must be a finite number'],
    ['research timeSec Infinity', (c) => { c.research[0].timeSec = Number.POSITIVE_INFINITY; }, 'timeSec must be a finite number'],
    ['research successChance NaN', (c) => { c.research[0].successChance = Number.NaN; }, 'successChance must be in (0, 1]'],
    ['research modStat mul Infinity', (c) => { c.research[0].effects[0].mul = Number.POSITIVE_INFINITY; }, 'modStat mul must be a finite number'],
    ['era daysPerSecond Infinity', (c) => { c.eras[2].daysPerSecond = Number.POSITIVE_INFINITY; }, 'daysPerSecond must be a finite number'],
    ['era targetMinutes NaN', (c) => { c.eras[2].targetMinutes = Number.NaN; }, 'targetMinutes must be a finite number'],
    ['chapter index NaN', (c) => { c.chapters[2].index = Number.NaN; }, 'index must be an integer'],
    ['chapter years NaN', (c) => { c.chapters[2].years.start = Number.NaN; }, 'chapter ch1: years must be integers'],
    ['chapter targetMinutes NaN', (c) => { c.chapters[2].targetMinutes = Number.NaN; }, 'chapter ch1: targetMinutes must be a finite number'],
    ['event weight NaN', (c) => { c.events[0].weight = Number.NaN; }, 'weight must be a finite number'],
    ['event tempModStat mul Infinity', (c) => { c.events[0].effects[0].mul = Number.POSITIVE_INFINITY; }, 'tempModStat needs finite mul and durationSec'],
    ['event cash amount NaN', (c) => { byId(c.events, 'ch0-census-advance').effects[0].amount = Number.NaN; }, 'cash amount must be a finite number'],
    [
      'event ambientHeat deltaC NaN',
      (c) => {
        c.events.push({
          id: 'ch0-test-ambient',
          nameKey: 'event.ch0.tube-burnout.name',
          descKey: 'event.ch0.tube-burnout.desc',
          eraRange: { from: 'ch0-g1', to: 'ch0-g1' },
          weight: 1,
          effects: [{ type: 'ambientHeat', deltaC: Number.NaN, durationSec: 30 }],
        });
      },
      'ambientHeat deltaC must be a finite number',
    ],
  ];

  it.each(cases)('rejects %s', (_name, mutate, fragment) => {
    const c = clone();
    mutate(c);
    expectError(c, fragment);
  });

  it('the real content passes the same checks', () => {
    expect(validateContent(CONTENT)).toEqual([]);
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
