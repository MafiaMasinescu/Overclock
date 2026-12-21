import { expect, it } from 'vitest';
import { CONTENT } from '.';
import type { ResearchDef, TaskDef } from './schema';

// Estimate full payouts once per non-repeatable task and three times per service.
// Reserve 15% for hardware, running costs, and research retries.
const SERVICE_COMPLETIONS = 3;
const CIVIL_BUDGET_FACTOR = 0.85;

const goals = new Map((CONTENT.goals ?? []).map((goal) => [goal.eraId, goal]));
const eraIndex = new Map(CONTENT.eras.map(({ id }, index) => [id, index]));
const researchById = new Map(CONTENT.research.map((research) => [research.id, research]));
const civilCatalog = CONTENT.tasks.filter(({ military }) => !military);

function sharedEvidence(sources: readonly TaskDef[]): readonly string[] {
  return (sources[0]?.grantsEvidence ?? []).filter((id) =>
    sources.every((task) => task.grantsEvidence?.includes(id)));
}

function researchPath(ids: readonly string[]): Set<ResearchDef> {
  const path = new Set<ResearchDef>();
  const pending = [...ids];
  while (pending.length > 0) {
    const id = pending.pop()!;
    const research = researchById.get(id);
    if (!research) throw new Error(`Unknown research ${id}`);
    if (path.has(research)) continue;
    path.add(research);
    pending.push(...research.prerequisites);
  }
  return path;
}

it('can reach each generation goal from its entry minimums using civil offers', () => {
  const completed = new Set<ResearchDef>();
  const completedTasks = new Set<TaskDef>();
  const carriedEvidence = new Set<string>();
  let entryCash = 0;
  let entryReputation = 0;

  for (const [index, era] of CONTENT.eras.entries()) {
    const goal = goals.get(era.id);
    if (!goal) continue;
    const introduced = civilCatalog.filter(({ eraRange }) => eraIndex.get(eraRange.from)! <= index);
    const civilTasks = introduced.filter((task) =>
      index <= eraIndex.get(task.eraRange.to)! && !completedTasks.has(task));
    const income = civilTasks.reduce((sum, task) =>
      sum + task.pay * (task.kind === 'service' ? SERVICE_COMPLETIONS : 1), 0);
    const reputation = civilTasks.reduce((sum, task) =>
      sum + task.reputation * (task.kind === 'service' ? SERVICE_COMPLETIONS : 1), 0);
    const evidence = new Set([
      ...civilTasks.flatMap((task) => task.grantsEvidence ?? []),
      ...carriedEvidence,
    ]);

    const required = goal.research ?? [];
    const paths = goal.anyResearch?.map((id) => researchPath([...required, id])) ?? [researchPath(required)];
    const pathEvidence = paths.map((path) => new Set([...path].flatMap((research) => research.requiresEvidence ?? [])));
    const availableCosts: number[] = [];
    const blocked: string[] = [];
    for (const path of paths) {
      const newResearch = [...path].filter((research) => !completed.has(research));
      const unavailable = newResearch.flatMap((research) => [
        ...(eraIndex.get(research.era)! > index ? [`${research.id} starts in ${research.era}`] : []),
        ...(research.requiresEvidence ?? []).filter((id) => !evidence.has(id))
          .map((id) => `${research.id} lacks ${id}`),
      ]);
      if (unavailable.length > 0) blocked.push(...unavailable);
      else availableCosts.push(newResearch.reduce((sum, research) => sum + research.costCash, 0));
    }

    expect.soft(availableCosts.length > 0,
      `${era.id}: ${[...new Set(blocked)].join(', ')}`).toBe(true);
    expect.soft(entryReputation + reputation, `${era.id}: civil reputation`).toBeGreaterThanOrEqual(goal.minReputation ?? 0);
    if (availableCosts.length > 0) {
      const researchCost = Math.min(...availableCosts);
      const budget = income * CIVIL_BUDGET_FACTOR;
      expect.soft(researchCost, `${era.id}: cash cost of required research`).toBeLessThanOrEqual(budget);
      expect.soft(entryCash + budget - researchCost, `${era.id}: cash after required research`)
        .toBeGreaterThanOrEqual(goal.minCash ?? 0);
    }

    // Credit only research and evidence guaranteed by every branch, including evidence
    // bundled with contracts which the prior goal forced the player to finish.
    for (const research of paths[0] ?? []) {
      if (paths.every((path) => path.has(research))) completed.add(research);
    }
    const requiredSources = [
      ...[...(pathEvidence[0] ?? [])]
        .filter((id) => pathEvidence.every((ids) => ids.has(id)))
        .map((id) => introduced.filter((task) => task.grantsEvidence?.includes(id))),
      ...(goal.completedTaskTags ?? [])
        .map((tag) => introduced.filter((task) => task.kind !== 'service' && task.tags.includes(tag))),
    ];
    for (const sources of requiredSources) {
      for (const id of sharedEvidence(sources)) carriedEvidence.add(id);
      if (sources.length === 1 && sources[0]!.kind !== 'service') completedTasks.add(sources[0]!);
    }
    entryCash = goal.minCash ?? 0;
    entryReputation = Math.max(entryReputation, goal.minReputation ?? 0);
  }
});

it('requires positive throughput for every benchmark used by a generation goal', () => {
  const benchmarks = new Map([
    ...(CONTENT.benchmarks ?? []),
    ...[...goals.values()].flatMap((goal) => goal.benchmarks ?? []),
  ].map((benchmark) => [benchmark.id, benchmark]));
  const missing = [...goals.values()].flatMap((goal) => [
    ...(goal.benchmarks ?? []).map(({ id }) => id),
    ...(goal.certifications ?? []),
  ].filter((id) => {
    const floor = benchmarks.get(id)?.minAvgUsefulFlops ?? 0;
    return !Number.isFinite(floor) || floor <= 0;
  }));
  expect([...new Set(missing)]).toEqual([]);
});
