/** Content validation: returns every problem found; an empty array means the content is consistent. */
import { generationGoalsFor } from './ch0/goals';
import { ACHIEVEMENT_FIELDS } from './schema';
import type { AchievementEvent, AchievementPredicate, AchievementTrigger, Content, EraRange, ResearchEffect, EventEffect } from './schema';

const SIDES = new Set(['n', 'e', 's', 'w']);
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY_PATTERN = /^[a-z0-9]+(\.[a-z0-9-]+)+$/;
const EPS = 1e-6;
const DAYS_PER_YEAR = 365;
/** Allowed relative error between an era's days-per-second and the value implied by its years and minutes. */
const PACE_TOLERANCE = 0.01;

/** A real, finite number. Rejects NaN, Infinity and anything that is not a number. */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function dupes(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) out.add(id);
    seen.add(id);
  }
  return [...out];
}

function validateAchievements(content: Content, err: (message: string) => void): void {
  const fields: ReadonlySet<string> = new Set(ACHIEVEMENT_FIELDS);
  const benchmarks = [...(content.benchmarks ?? []), ...generationGoalsFor(content).flatMap((goal) => goal.benchmarks ?? [])];
  const catalogs: Record<string, readonly { id: string }[]> = {
    'task/completed': content.tasks, 'task/offered': content.tasks, 'task/declined': content.tasks,
    'research/completed': content.research, 'event/triggered': content.events, 'bench/passed': benchmarks,
  };
  const cells = new Set<string>();
  const cosmetics = new Set<string>();

  function predicate(test: AchievementPredicate, owner: string, kind?: string): void {
    if (!fields.has(test.field)) err(`${owner}: invalid achievement field ${test.field}`);
    const value = test.value;
    const fieldValue = typeof value === 'object' && value !== null && fields.has(value.field);
    const stringValue = typeof value === 'string' && value.length > 0;
    switch (test.op) {
      case 'present':
        if (value !== undefined) err(`${owner}: present does not take a value`);
        break;
      case 'eq':
        if (!fieldValue && !stringValue && !isFiniteNumber(value) && typeof value !== 'boolean') {
          err(`${owner}: invalid equality value`);
        }
        break;
      case 'prefix':
      case 'includes':
      case 'includesPrefix':
        if (!stringValue) err(`${owner}: ${test.op} needs a string`);
        break;
      case 'lt':
      case 'lte':
      case 'gt':
      case 'gte':
        if (!fieldValue && !isFiniteNumber(value)) err(`${owner}: ${test.op} needs a numeric value or field`);
        break;
      default: err(`${owner}: invalid achievement comparison`);
    }

    if (!stringValue) return;
    let catalog: readonly { id: string }[] | undefined;
    if (test.field === 'event.id' || test.field === 'event.taskId') catalog = kind ? catalogs[kind] : undefined;
    if (['task.eraFrom', 'event.fromEraId', 'event.toEraId'].includes(test.field)) catalog = content.eras;
    if (test.field === 'state.installedModules') catalog = content.modules;
    if (test.field === 'challenge.id') catalog = content.challenges ?? [];
    if (catalog && !catalog.some(({ id }) =>
      test.op === 'prefix' || test.op === 'includesPrefix' ? id.startsWith(value) : id === value)) {
      err(`${owner}: unknown ${test.field} value ${value}`);
    }
  }

  function match(event: AchievementEvent, owner: string): void {
    if (!/^[a-z][a-z-]*\/[a-z][a-z-]*$/.test(event.kind)) err(`${owner}: invalid event kind ${event.kind}`);
    for (const test of event.where ?? []) predicate(test, owner, event.kind);
  }

  function trigger(def: AchievementTrigger, owner: string): void {
    switch (def.type) {
      case 'all':
      case 'any':
        if (!def.triggers.length) err(`${owner}: empty ${def.type} trigger`);
        for (const child of def.triggers) trigger(child, owner);
        break;
      case 'state':
        if (!def.where.length) err(`${owner}: empty state trigger`);
        for (const test of def.where) predicate(test, owner);
        break;
      case 'event':
        match(def.event, owner);
        if (def.scope !== undefined && !['run', 'chapter', 'generation'].includes(def.scope)) {
          err(`${owner}: invalid achievement scope`);
        }
        if (!def.scope && (def.count !== undefined || def.none || def.distinctBy || def.clearOn || def.removeOn)) {
          err(`${owner}: count options require an achievement scope`);
        }
        if (def.count !== undefined && (!Number.isSafeInteger(def.count) || def.count < 1 || def.none)) {
          err(`${owner}: invalid achievement count`);
        }
        if (def.distinctBy !== undefined && !fields.has(def.distinctBy)) err(`${owner}: invalid distinct field`);
        if (def.clearOn) match(def.clearOn, owner);
        if (def.removeOn) {
          if (!def.distinctBy) err(`${owner}: removeOn requires a distinct field`);
          match(def.removeOn, owner);
        }
        break;
      default: err(`${owner}: invalid achievement trigger`);
    }
  }

  for (const def of content.achievements ?? []) {
    const owner = `achievement ${def.id}`;
    const cell = `${def.row},${def.col}`;
    if (!ID_PATTERN.test(def.id)) err(`${owner}: invalid id`);
    if (typeof def.hidden !== 'boolean') err(`${owner}: hidden must be boolean`);
    if (!Number.isInteger(def.row) || def.row < 1 || def.row > 12 ||
      !Number.isInteger(def.col) || def.col < 1 || def.col > 5) err(`${owner}: invalid grid cell ${cell}`);
    if (cells.has(cell)) err(`${owner}: duplicate grid cell ${cell}`);
    cells.add(cell);
    if (def.reward.type === 'cash') {
      if (![100, 150, 200, 250].includes(def.reward.amount)) err(`${owner}: invalid cash reward`);
    } else if (def.reward.type === 'cosmetic') {
      if (!ID_PATTERN.test(def.reward.id) || cosmetics.has(def.reward.id)) err(`${owner}: invalid or duplicate cosmetic id`);
      cosmetics.add(def.reward.id);
    } else err(`${owner}: invalid achievement reward`);
    trigger(def.trigger, owner);
  }
}

export function validateContent(content: Content): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(msg);

  const { chapters, eras, modules, tasks, research, events } = content;

  // --- unique ids ---
  const collections: Array<[string, readonly { id: string }[]]> = [
    ['chapter', chapters],
    ['era', eras],
    ['module', modules],
    ['task', tasks],
    ['research', research],
    ['event', events],
    ['meta-upgrade', content.metaUpgrades ?? []],
    ['challenge', content.challenges ?? []],
    ['achievement', content.achievements ?? []],
  ];
  for (const [name, list] of collections) {
    for (const id of dupes(list.map((x) => x.id))) err(`duplicate ${name} id: ${id}`);
  }

  const eraIndex = new Map<string, number>();
  eras.forEach((e, i) => {
    if (!eraIndex.has(e.id)) eraIndex.set(e.id, i);
  });
  const moduleIds = new Set(modules.map((m) => m.id));
  const researchById = new Map(research.map((r) => [r.id, r]));
  const moduleTags = new Set(modules.flatMap((m) => m.tags));

  // --- eras: valid, contiguous, non-overlapping ---
  eras.forEach((e, i) => {
    if (!Number.isInteger(e.startYear) || !Number.isInteger(e.endYear)) err(`era ${e.id}: years must be integers`);
    if (e.endYear < e.startYear) err(`era ${e.id}: endYear (inclusive) must not be before startYear`);
    if (e.chapter === -1) err(`era ${e.id}: the prolog is off-calendar and must not have eras`);
    if (!isFiniteNumber(e.daysPerSecond)) err(`era ${e.id}: daysPerSecond must be a finite number`);
    else if (!(e.daysPerSecond > 0)) err(`era ${e.id}: daysPerSecond must be positive`);
    if (!isFiniteNumber(e.targetMinutes)) err(`era ${e.id}: targetMinutes must be a finite number`);
    else if (!(e.targetMinutes > 0)) err(`era ${e.id}: targetMinutes must be positive`);
    if (isFiniteNumber(e.targetMinutes) && isFiniteNumber(e.daysPerSecond) && e.targetMinutes > 0 && e.endYear >= e.startYear && e.daysPerSecond > 0) {
      const implied = ((e.endYear - e.startYear + 1) * DAYS_PER_YEAR) / (e.targetMinutes * 60);
      if (Math.abs(implied - e.daysPerSecond) / implied > PACE_TOLERANCE) {
        err(`era ${e.id}: daysPerSecond ${e.daysPerSecond} does not fit its years in ${e.targetMinutes} min (expected about ${implied.toFixed(4)})`);
      }
    }
    const prev = eras[i - 1];
    if (prev) {
      if (e.startYear <= prev.endYear) err(`era ${e.id} overlaps ${prev.id}`);
      else if (e.startYear !== prev.endYear + 1) err(`gap between era ${prev.id} and ${e.id}`);
    }
  });

  // --- chapters ---
  const chapterByIndex = new Map(chapters.map((c) => [c.index, c]));
  for (const id of dupes(chapters.map((c) => String(c.index)))) err(`duplicate chapter index: ${id}`);
  chapters.forEach((c, i) => {
    const prev = chapters[i - 1];
    if (prev && c.index <= prev.index) err(`chapter ${c.id}: chapters must be in ascending index order`);
    if (!Number.isInteger(c.index)) err(`chapter ${c.id}: index must be an integer`);
    else if (c.index < -1 || c.index > 8) err(`chapter ${c.id}: index ${c.index} outside -1..8`);
    if (!Number.isInteger(c.years.start) || !Number.isInteger(c.years.end)) err(`chapter ${c.id}: years must be integers`);
    const offCalendar = c.index === -1;
    if (offCalendar !== (c.offCalendar === true)) err(`chapter ${c.id}: offCalendar must be set exactly on the prolog (index -1)`);
    const n = c.generations.length;
    const expected = offCalendar ? '0 (off-calendar)' : c.index === 8 ? '1' : '3-5';
    if (offCalendar ? n !== 0 : c.index === 8 ? n !== 1 : n < 3 || n > 5) {
      err(`chapter ${c.id}: has ${n} generations (expected ${expected})`);
    }
    if (!isFiniteNumber(c.targetMinutes)) err(`chapter ${c.id}: targetMinutes must be a finite number`);
    else if (!(c.targetMinutes > 0)) err(`chapter ${c.id}: targetMinutes must be positive`);
    if (offCalendar) return;
    let minutes = 0;
    let lastStart = Number.NEGATIVE_INFINITY;
    let lastId = '';
    c.generations.forEach((gid, gi) => {
      const era = eras.find((e) => e.id === gid);
      if (!era) {
        err(`chapter ${c.id}: generation ${gid} does not exist`);
        return;
      }
      if (era.chapter !== c.index) err(`chapter ${c.id}: era ${gid} belongs to chapter ${era.chapter}`);
      if (era.generationIndex !== gi + 1) err(`chapter ${c.id}: era ${gid} has generationIndex ${era.generationIndex}, expected ${gi + 1}`);
      if (era.startYear <= lastStart) {
        err(`chapter ${c.id}: generations are not in chronological order (${gid} does not come after ${lastId})`);
      }
      lastStart = era.startYear;
      lastId = gid;
      minutes += era.targetMinutes;
    });
    if (Math.abs(minutes - c.targetMinutes) > 0.01) {
      err(`chapter ${c.id}: targetMinutes ${c.targetMinutes} differs from the sum of its generations (${minutes})`);
    }
    const first = eras.find((e) => e.id === c.generations[0]);
    const last = eras.find((e) => e.id === c.generations[c.generations.length - 1]);
    if (first && Math.abs(first.startYear - c.years.start) > EPS) err(`chapter ${c.id}: years.start does not match its first generation`);
    if (last && Math.abs(last.endYear - c.years.end) > EPS) err(`chapter ${c.id}: years.end does not match its last generation`);
  });
  for (const e of eras) {
    const c = chapterByIndex.get(e.chapter);
    if (!c) err(`era ${e.id}: chapter ${e.chapter} does not exist`);
    else if (!c.generations.includes(e.id)) err(`era ${e.id}: not listed in the generations of chapter ${c.id}`);
    if (e.obsoleteAfterGenerations !== undefined &&
      (!Number.isSafeInteger(e.obsoleteAfterGenerations) || e.obsoleteAfterGenerations < 0)) {
      err(`era ${e.id}: obsoleteAfterGenerations must be a nonnegative integer`);
    }
  }

  // --- generation goals ---
  const goals = generationGoalsFor(content);
  const benchmarks = [...(content.benchmarks ?? []), ...goals.flatMap((goal) => goal.benchmarks ?? [])];
  const benchmarkIds = new Set(benchmarks.map(({ id }) => id));
  const completedTaskTags = new Set(tasks.filter(({ kind }) => kind !== 'service').flatMap(({ tags }) => tags));
  for (const id of dupes(goals.map(({ eraId }) => eraId))) err(`duplicate generation goal: ${id}`);
  for (const id of dupes(benchmarks.map(({ id }) => id))) err(`duplicate benchmark id: ${id}`);
  for (const goal of goals) {
    const o = `goal ${goal.eraId}`;
    if (!eraIndex.has(goal.eraId)) err(`${o}: era does not exist`);
    for (const id of [...(goal.research ?? []), ...(goal.anyResearch ?? [])]) {
      if (!researchById.has(id)) err(`${o}: unknown research ${id}`);
    }
    if (goal.anyResearch?.length === 0) err(`${o}: anyResearch needs at least one id`);
    for (const id of goal.certifications ?? []) {
      if (!benchmarkIds.has(id)) err(`${o}: unknown benchmark ${id}`);
    }
    for (const benchmark of goal.benchmarks ?? []) {
      if (!isFiniteNumber(benchmark.durationSec) || benchmark.durationSec <= 0 ||
        (benchmark.minAvgUsefulFlops !== undefined &&
          (!isFiniteNumber(benchmark.minAvgUsefulFlops) || benchmark.minAvgUsefulFlops < 0)) ||
        (benchmark.minStability !== undefined &&
          (!isFiniteNumber(benchmark.minStability) || benchmark.minStability < 0 || benchmark.minStability > 1)) ||
        (benchmark.maxTempC !== undefined && !isFiniteNumber(benchmark.maxTempC))) {
        err(`${o}: invalid benchmark ${benchmark.id}`);
      }
    }
    for (const tag of goal.completedTaskTags ?? []) {
      if (!completedTaskTags.has(tag)) err(`${o}: no completable task has tag ${tag}`);
    }
    for (const id of new Set([...(goal.retrofit ?? []), ...(goal.obsolete ?? [])])) {
      if (!moduleIds.has(id)) err(`${o}: unknown module ${id}`);
      if (goal.retrofit?.includes(id) && goal.obsolete?.includes(id)) err(`${o}: conflicting classifications for ${id}`);
    }
    for (const value of [goal.minCash, goal.minReputation]) {
      if (value !== undefined && (!isFiniteNumber(value) || value < 0)) err(`${o}: invalid resource minimum`);
    }
  }

  // --- helpers ---
  const checkEra = (owner: string, id: string) => {
    if (!eraIndex.has(id)) err(`${owner}: era ${id} does not exist`);
  };
  const checkRange = (owner: string, r: EraRange) => {
    checkEra(owner, r.from);
    checkEra(owner, r.to);
    const a = eraIndex.get(r.from);
    const b = eraIndex.get(r.to);
    if (a !== undefined && b !== undefined && a > b) err(`${owner}: era range ${r.from}..${r.to} is reversed`);
  };
  const checkTarget = (owner: string, target: string) => {
    if (target === '*') return;
    if (target.startsWith('tag:')) {
      if (!moduleTags.has(target.slice(4))) err(`${owner}: no module has tag ${target.slice(4)}`);
    } else if (!moduleIds.has(target)) err(`${owner}: target module ${target} does not exist`);
  };

  // --- modules ---
  for (const m of modules) {
    const o = `module ${m.id}`;
    checkEra(o, m.era);
    const era = eras.find((e) => e.id === m.era);
    if (era && era.chapter !== m.chapter) err(`${o}: chapter ${m.chapter} differs from its era's chapter ${era.chapter}`);
    if (!isFiniteNumber(m.cost)) err(`${o}: cost must be a finite number`);
    else if (!(m.cost > 0)) err(`${o}: cost must be positive`);
    if (!isFiniteNumber(m.upkeepPerMin)) err(`${o}: upkeepPerMin must be a finite number`);
    else if (m.upkeepPerMin < 0) err(`${o}: upkeepPerMin must not be negative`);
    if (!Number.isInteger(m.size.w) || !Number.isInteger(m.size.h) || m.size.w < 1 || m.size.h < 1) err(`${o}: size must be positive integers`);
    for (const net of ['power', 'data'] as const) {
      for (const side of m.ports[net]) if (!SIDES.has(side)) err(`${o}: invalid ${net} port side ${String(side)}`);
    }
    for (const [stat, value] of Object.entries(m.stats)) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) err(`${o}: stat ${stat} must be a non-negative number`);
    }
    const { reliability, coolingRadius } = m.stats;
    if (reliability !== undefined && !(reliability >= 0 && reliability <= 1)) err(`${o}: reliability must be between 0 and 1`);
    if (coolingRadius !== undefined && (!Number.isInteger(coolingRadius) || coolingRadius < 0)) {
      err(`${o}: coolingRadius must be an integer of at least 0`);
    }
    if (m.unlockedBy !== null) {
      const r = researchById.get(m.unlockedBy);
      if (!r) err(`${o}: unlockedBy research ${m.unlockedBy} does not exist`);
      else if (!r.effects.some((e) => e.type === 'unlockModule' && e.id === m.id)) {
        err(`${o}: research ${r.id} does not unlock it (missing unlockModule effect)`);
      }
    }
  }

  // --- research ---
  // Evidence -> era positions where a non-military task that grants it starts. A research can use evidence
  // only if one of these is no later than the research's own era.
  const civilEvidence = new Map<string, number[]>();
  for (const t of tasks) {
    if (t.military) continue;
    for (const ev of t.grantsEvidence ?? []) {
      const starts = civilEvidence.get(ev) ?? [];
      starts.push(eraIndex.get(t.eraRange.from) ?? Number.POSITIVE_INFINITY);
      civilEvidence.set(ev, starts);
    }
  }

  for (const r of research) {
    const o = `research ${r.id}`;
    checkEra(o, r.era);
    if (!isFiniteNumber(r.costRD)) err(`${o}: costRD must be a finite number`);
    else if (!(r.costRD > 0)) err(`${o}: costRD must be positive`);
    if (!isFiniteNumber(r.costCash)) err(`${o}: costCash must be a finite number`);
    else if (r.costCash < 0) err(`${o}: costCash must not be negative`);
    if (!isFiniteNumber(r.timeSec)) err(`${o}: timeSec must be a finite number`);
    else if (!(r.timeSec > 0)) err(`${o}: timeSec must be positive`);
    if (!(r.successChance > 0 && r.successChance <= 1)) err(`${o}: successChance must be in (0, 1]`);
    for (const p of r.prerequisites) {
      if (p === r.id) err(`${o}: lists itself as a prerequisite`);
      else if (!researchById.has(p)) err(`${o}: prerequisite ${p} does not exist`);
    }
    const researchEra = eraIndex.get(r.era);
    for (const ev of r.requiresEvidence ?? []) {
      const starts = civilEvidence.get(ev);
      if (!starts) err(`${o}: evidence ${ev} cannot be obtained from any non-military task`);
      else if (researchEra !== undefined && !starts.some((s) => s <= researchEra)) {
        err(`${o}: evidence ${ev} is granted by non-military tasks only from later eras, not by ${r.era}`);
      }
    }
    r.effects.forEach((eff: ResearchEffect) => {
      if (eff.type === 'modStat') {
        checkTarget(o, eff.target);
        if (!isFiniteNumber(eff.mul)) err(`${o}: modStat mul must be a finite number`);
        else if (!(eff.mul > 0)) err(`${o}: modStat mul must be positive`);
      } else if (eff.type === 'unlockModule') {
        if (!moduleIds.has(eff.id)) err(`${o}: unlockModule ${eff.id} does not exist`);
        else if (modules.find((m) => m.id === eff.id)?.unlockedBy !== r.id) err(`${o}: module ${eff.id} is not marked unlockedBy this research`);
      } else if (!eff.feature) err(`${o}: unlockFeature needs a feature name`);
    });
  }
  // prerequisite cycles
  const state = new Map<string, 1 | 2>();
  const visit = (id: string, path: string[]) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      err(`research prerequisite cycle: ${[...path, id].join(' -> ')}`);
      return;
    }
    state.set(id, 1);
    for (const p of researchById.get(id)?.prerequisites ?? []) if (researchById.has(p)) visit(p, [...path, id]);
    state.set(id, 2);
  };
  for (const r of research) visit(r.id, []);

  // exclusive groups: researching one member locks the others, so a node cannot need two members of one group,
  // even indirectly (through its prerequisites' prerequisites).
  for (const r of research) {
    const seen = new Set<string>();
    const stack = [...r.prerequisites];
    const firstInGroup = new Map<string, string>();
    for (let p = stack.pop(); p !== undefined; p = stack.pop()) {
      if (seen.has(p) || p === r.id) continue;
      seen.add(p);
      const node = researchById.get(p);
      if (!node) continue;
      stack.push(...node.prerequisites);
      const group = node.exclusiveGroup;
      if (group === undefined) continue;
      const first = firstInGroup.get(group);
      if (first !== undefined) err(`research ${r.id}: needs both ${first} and ${p}, which are in exclusive group ${group}`);
      else firstInGroup.set(group, p);
    }
  }

  // --- tasks ---
  for (const t of tasks) {
    const o = `task ${t.id}`;
    checkRange(o, t.eraRange);
    if (!isFiniteNumber(t.work)) err(`${o}: work must be a finite number`);
    else if (!(t.work > 0)) err(`${o}: work must be positive`);
    if (!isFiniteNumber(t.minCompute)) err(`${o}: minCompute must be a finite number`);
    else if (t.minCompute < 0) err(`${o}: minCompute must not be negative`);
    if (!isFiniteNumber(t.memory)) err(`${o}: memory must be a finite number`);
    else if (t.memory < 0) err(`${o}: memory must not be negative`);
    if (t.deadlineSec !== null && !isFiniteNumber(t.deadlineSec)) err(`${o}: deadlineSec must be a finite number or null`);
    else if (t.deadlineSec !== null && !(t.deadlineSec > 0)) err(`${o}: deadlineSec must be positive or null`);
    for (const [name, value] of [
      ['pay', t.pay],
      ['researchData', t.researchData],
      ['reputation', t.reputation],
    ] as const) {
      if (!isFiniteNumber(value)) err(`${o}: ${name} must be a finite number`);
    }
    if (t.pay < 0 || t.researchData < 0 || t.reputation < 0) err(`${o}: pay/researchData/reputation must not be negative`);
    if (t.stages) {
      if (t.stages.length < 2) err(`${o}: stages needs at least 2 entries`);
      for (const id of dupes(t.stages.map((s) => s.id))) err(`${o}: duplicate stage id ${id}`);
      for (const s of t.stages) {
        if (!isFiniteNumber(s.work)) err(`${o}: stage ${s.id} work must be a finite number`);
        else if (!(s.work > 0)) err(`${o}: stage ${s.id} work must be positive`);
        for (const [name, value] of [
          ['minCompute', s.minCompute],
          ['memory', s.memory],
        ] as const) {
          if (value === undefined) continue;
          if (!isFiniteNumber(value)) err(`${o}: stage ${s.id} ${name} must be a finite number`);
          else if (value < 0) err(`${o}: stage ${s.id} ${name} must not be negative`);
        }
      }
      const sum = t.stages.reduce((a, s) => a + s.work, 0);
      if (Math.abs(sum - t.work) > EPS) err(`${o}: stage work sums to ${sum}, expected ${t.work}`);
    }
  }

  // --- events ---
  for (const ev of events) {
    const o = `event ${ev.id}`;
    checkRange(o, ev.eraRange);
    if (!isFiniteNumber(ev.weight)) err(`${o}: weight must be a finite number`);
    else if (!(ev.weight > 0)) err(`${o}: weight must be positive`);
    ev.effects.forEach((eff: EventEffect) => {
      if (eff.type === 'tempModStat' || eff.type === 'moduleCost') {
        checkTarget(o, eff.target);
        if (!isFiniteNumber(eff.mul) || !isFiniteNumber(eff.durationSec)) err(`${o}: ${eff.type} needs finite mul and durationSec`);
        else if (!(eff.mul > 0) || !(eff.durationSec > 0)) err(`${o}: ${eff.type} needs positive mul and durationSec`);
      } else if (eff.type === 'ambientHeat') {
        if (!isFiniteNumber(eff.deltaC)) err(`${o}: ambientHeat deltaC must be a finite number`);
        if (!isFiniteNumber(eff.durationSec)) err(`${o}: ambientHeat durationSec must be a finite number`);
        else if (!(eff.durationSec > 0)) err(`${o}: ambientHeat needs positive durationSec`);
      } else if (!isFiniteNumber(eff.amount)) {
        err(`${o}: ${eff.type} amount must be a finite number`);
      }
    });
  }

  for (const upgrade of content.metaUpgrades ?? []) {
    const o = `meta-upgrade ${upgrade.id}`;
    if (!ID_PATTERN.test(upgrade.id)) err(`${o}: invalid id`);
    if (!Number.isSafeInteger(upgrade.costInsights) || upgrade.costInsights <= 0) {
      err(`${o}: costInsights must be a positive integer`);
    }
    if (upgrade.repeatable !== undefined && typeof upgrade.repeatable !== 'boolean') err(`${o}: repeatable must be boolean`);
  }
  for (const challenge of content.challenges ?? []) {
    if (!ID_PATTERN.test(challenge.id)) err(`challenge ${challenge.id}: invalid id`);
  }
  validateAchievements(content, err);

  // --- text keys ---
  for (const key of requiredKeys(content)) {
    if (!KEY_PATTERN.test(key)) err(`malformed i18n key: ${key}`);
  }

  return errors;
}

/** Every i18n key the content uses, sorted and de-duplicated. The i18n owner checks translations against it. */
export function requiredKeys(content: Content): string[] {
  const keys = new Set<string>();
  for (const c of content.chapters) keys.add(c.nameKey);
  for (const e of content.eras) keys.add(e.nameKey);
  for (const goal of generationGoalsFor(content)) keys.add(goal.nameKey);
  for (const m of content.modules) {
    keys.add(m.nameKey);
    keys.add(m.descKey);
  }
  for (const t of content.tasks) {
    keys.add(t.nameKey);
    for (const s of t.stages ?? []) keys.add(s.nameKey);
  }
  for (const r of content.research) {
    keys.add(r.nameKey);
    keys.add(r.descKey);
  }
  for (const ev of content.events) {
    keys.add(ev.nameKey);
    keys.add(ev.descKey);
  }
  for (const upgrade of content.metaUpgrades ?? []) {
    keys.add(upgrade.nameKey);
    keys.add(upgrade.descKey);
    keys.add(upgrade.limitKey);
  }
  for (const challenge of content.challenges ?? []) {
    keys.add(challenge.nameKey);
    keys.add(challenge.rulesKey);
    keys.add(challenge.outcomeKey);
  }
  for (const achievement of content.achievements ?? []) {
    keys.add(achievement.nameKey);
    keys.add(achievement.descKey);
    keys.add(achievement.noteKey);
    if (achievement.reward.type === 'cosmetic') keys.add(achievement.reward.nameKey);
  }
  return [...keys].sort();
}
