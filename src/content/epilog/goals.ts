import type { GenerationGoalDef } from '../schema';

// The existing campaign ending is calendar-driven. Landauer validation and Boundary Reset
// are feature unlocks until the epilog can track a validated Singularity Data outcome.
export const EPILOG_GOALS = [
  { eraId: 'epilog', nameKey: 'campaign.epilog.goal' },
] as const satisfies readonly GenerationGoalDef[];
