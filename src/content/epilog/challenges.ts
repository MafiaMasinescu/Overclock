import type { ChallengeDef } from '../schema';

export const EPILOG_CHALLENGES = [
  {
    id: 'compute-cup',
    nameKey: 'challenge.compute-cup.name',
    rulesKey: 'challenge.compute-cup.rules',
    outcomeKey: 'challenge.compute-cup.outcome',
  },
  {
    id: 'fixed-budget',
    nameKey: 'challenge.fixed-budget.name',
    rulesKey: 'challenge.fixed-budget.rules',
    outcomeKey: 'challenge.fixed-budget.outcome',
  },
  {
    id: 'low-power',
    nameKey: 'challenge.low-power.name',
    rulesKey: 'challenge.low-power.rules',
    outcomeKey: 'challenge.low-power.outcome',
  },
  {
    id: 'no-overclock',
    nameKey: 'challenge.no-overclock.name',
    rulesKey: 'challenge.no-overclock.rules',
    outcomeKey: 'challenge.no-overclock.outcome',
  },
  {
    id: 'speedrun-generation',
    nameKey: 'challenge.speedrun-generation.name',
    rulesKey: 'challenge.speedrun-generation.rules',
    outcomeKey: 'challenge.speedrun-generation.outcome',
  },
] as const satisfies readonly ChallengeDef[];
