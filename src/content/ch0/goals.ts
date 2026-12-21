import type { BenchmarkDef, Content, GenerationGoalDef, SimContent } from '../schema';

function peak(generation: number, minAvgUsefulFlops: number): BenchmarkDef {
  return { id: `ch0-g${generation}-peak`, durationSec: 15, minAvgUsefulFlops, forbidShutdown: true };
}

function sustained(generation: number, durationSec: number): BenchmarkDef {
  return { id: `ch0-g${generation}-sustained`, durationSec, forbidShutdown: true };
}

const earlyMemoryAndRelays = ['ch0-relay-bank', 'ch0-delay-line', 'ch0-williams-tube'];
const tubeRetrofits = ['ch0-tube-bank', 'ch0-control-unit', 'ch0-generator'];

export const CH0_GOALS: readonly GenerationGoalDef[] = [
  {
    eraId: 'ch0-g1',
    nameKey: 'campaign.ch0.g1.goal',
    research: ['ch0-stored-program-architecture'],
    benchmarks: [peak(1, 1_000), sustained(1, 90)],
    minCash: 1_500,
    minReputation: 2,
  },
  {
    eraId: 'ch0-g2',
    nameKey: 'campaign.ch0.g2.goal',
    research: ['ch0-regulated-power-research', 'ch0-checkpoint-restart'],
    benchmarks: [peak(2, 2_400), sustained(2, 120)],
    completedTaskTags: ['MEMORY-HEAVY'],
    minCash: 3_000,
    minReputation: 4,
    retrofit: [...earlyMemoryAndRelays, 'ch0-generator'],
  },
  {
    eraId: 'ch0-g3',
    nameKey: 'campaign.ch0.g3.goal',
    research: ['ch0-core-memory-study'],
    anyResearch: ['ch0-fixed-point-library', 'ch0-floating-point-library'],
    benchmarks: [peak(3, 3_000), sustained(3, 120)],
    minCash: 5_000,
    minReputation: 6,
    retrofit: tubeRetrofits,
    obsolete: earlyMemoryAndRelays,
  },
  {
    eraId: 'ch0-g4',
    nameKey: 'campaign.ch0.g4.goal',
    research: ['ch0-discrete-transistor-prototype', 'ch0-blueprint-cell-a'],
    benchmarks: [peak(4, 5_500), sustained(4, 180)],
    completedTaskTags: ['PARALLEL', 'MEMORY-HEAVY'],
    minCash: 8_000,
    minReputation: 8,
    retrofit: [...tubeRetrofits, 'ch0-drum'],
    obsolete: earlyMemoryAndRelays,
  },
];

/** Bare timelines and partial catalogs can supply their own goals. */
export function generationGoalsFor(content: SimContent & Pick<Content, 'goals'>): readonly GenerationGoalDef[] {
  if (content.goals) return content.goals;
  const eras = new Set(content.eras.map(({ id }) => id));
  const research = new Set(content.research?.map(({ id }) => id));
  return CH0_GOALS.filter((goal) => eras.has(goal.eraId) &&
    [...(goal.research ?? []), ...(goal.anyResearch ?? [])].every((id) => research.has(id)));
}
