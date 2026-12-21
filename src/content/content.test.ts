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
    expect(() => loadContent(c as unknown as Content)).toThrow(/2 problems/);
  });
});
