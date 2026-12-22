import type { TaskDef } from '../schema';

// Rates use 400 FLOP/s per compute unit. Work uses 6 sim work units per 400 draft operations.
// Work, minCompute and memory fit the hall a player arrives with in the contract's first generation.
export const EPILOG_TASKS = [
  {
    id: 'ch8-landauer-suite',
    kind: 'project',
    nameKey: 'task.ch8.landauer-suite.name',
    // The existing campaign calls the draft's ch8-g1 era epilog.
    eraRange: { from: 'epilog', to: 'epilog' },
    tags: ['LANDauer', 'REVERSIBLE', 'THERMAL'],
    work: 900_000_000_000,
    minCompute: 41_000_000,
    // The draft omits task-level memory; use the highest stage requirement.
    memory: 4_294_967_296,
    deadlineSec: 1_200,
    pay: 20_000_000,
    researchData: 420,
    reputation: 22,
    military: false,
    stages: [
      { id: 'measure', nameKey: 'task.ch8.landauer-suite.stage.measure', work: 75_000_000_000, minCompute: 41_000_000, memory: 2_147_483_648 },
      { id: 'reverse', nameKey: 'task.ch8.landauer-suite.stage.reverse', work: 675_000_000_000, minCompute: 41_000_000, memory: 4_294_967_296 },
      { id: 'balance', nameKey: 'task.ch8.landauer-suite.stage.balance', work: 150_000_000_000, minCompute: 41_000_000, memory: 2_147_483_648 },
    ],
    grantsEvidence: ['evidence-heat-wall'],
  },
] as const satisfies readonly TaskDef[];
