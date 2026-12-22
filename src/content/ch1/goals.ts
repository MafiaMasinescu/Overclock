import type { BenchmarkDef, GenerationGoalDef } from '../schema';

// Sustain half the generation's peak threshold over the longer run.
function benchmarks(generation: number, peakFlops: number, sustainedSec: number): readonly BenchmarkDef[] {
  return [
    { id: `ch1-g${generation}-peak`, durationSec: 15, minAvgUsefulFlops: peakFlops, forbidShutdown: true },
    { id: `ch1-g${generation}-sustained`, durationSec: sustainedSec, minAvgUsefulFlops: peakFlops / 2, forbidShutdown: true },
  ];
}

export const CH1_GOALS = [
  {
    eraId: 'ch1-g1',
    nameKey: 'campaign.ch1.g1.goal',
    research: ['ch1-planar-passivation', 'ch1-ssi-cell-fabrication', 'ch1-batch-job-control'],
    benchmarks: benchmarks(1, 18_000, 120),
    completedTaskTags: ['CH1-TRAFFIC-CORRELATION'],
    minCash: 18_000,
    minReputation: 5,
    retrofit: ['ch0-transistor-prototype', 'ch0-control-unit', 'ch0-drum'],
    obsolete: ['ch0-tube-bank', 'ch0-williams-tube', 'ch0-relay-bank', 'ch0-delay-line'],
  },
  {
    eraId: 'ch1-g2',
    nameKey: 'campaign.ch1.g2.goal',
    research: ['ch1-disk-pack-seek-control', 'ch1-fortran-like-compiler', 'ch1-cobol-like-compiler'],
    benchmarks: benchmarks(2, 55_000, 150),
    completedTaskTags: ['CH1-DISK-CATALOG', 'CH1-COMPILER-EQUIVALENCE'],
    minCash: 27_000,
    minReputation: 7,
    retrofit: ['ch1-discrete-transistor-bank', 'ch0-regulated-supply', 'ch0-card-reader'],
    obsolete: ['ch0-transistor-prototype', 'ch0-control-unit', 'ch0-drum'],
  },
  {
    eraId: 'ch1-g3',
    nameKey: 'campaign.ch1.g3.goal',
    research: ['ch1-msi-ttl-platform', 'ch1-standard-peripheral-interface', 'ch1-family-system-image'],
    benchmarks: benchmarks(3, 180_000, 180),
    completedTaskTags: ['CH1-FAMILY-PORTABILITY'],
    minCash: 42_000,
    minReputation: 9,
    retrofit: ['ch1-ssi-logic-card', 'ch1-core-memory-frame', 'ch1-discrete-transistor-bank'],
    // The line printer already requires spooling, so it remains eligible.
    obsolete: ['ch1-planar-transistor-bank', 'ch0-card-punch'],
  },
  {
    eraId: 'ch1-g4',
    nameKey: 'campaign.ch1.g4.goal',
    research: ['ch1-mos-gate-process', 'ch1-mos-yield-screening', 'ch1-if-then-automation', 'ch1-family-system-image'],
    benchmarks: benchmarks(4, 450_000, 180),
    // The campaign tracks workload coverage through completed task tags.
    completedTaskTags: ['PARALLEL', 'MEMORY-HEAVY', 'BATCH', 'TIMESHARING'],
    minCash: 130_000,
    minReputation: 11,
    retrofit: ['ch1-msi-ttl-slice', 'ch1-ssi-logic-card', 'ch0-regulated-supply'],
    obsolete: ['ch1-discrete-transistor-bank', 'ch1-planar-transistor-bank', 'ch0-tube-bank', 'ch0-williams-tube'],
  },
] as const satisfies readonly GenerationGoalDef[];
