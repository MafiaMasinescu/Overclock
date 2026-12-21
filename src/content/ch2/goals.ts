import type { BenchmarkDef, GenerationGoalDef } from '../schema';

// Sustain half the generation's peak threshold over the longer run.
function benchmarks(generation: number, peakFlops: number, sustainedSec: number): readonly BenchmarkDef[] {
  return [
    { id: `ch2-g${generation}-peak`, durationSec: 15, minAvgUsefulFlops: peakFlops, forbidShutdown: true },
    { id: `ch2-g${generation}-sustained`, durationSec: sustainedSec, minAvgUsefulFlops: peakFlops / 2, forbidShutdown: true },
  ];
}

export const CH2_GOALS = [
  {
    eraId: 'ch2-g1',
    nameKey: 'campaign.ch2.g1.goal',
    research: ['ch2-eight-bit-integration', 'ch2-dram-refresh', 'ch2-floppy-controller'],
    benchmarks: benchmarks(1, 45_000, 120),
    completedTaskTags: ['CH2-FLOPPY'],
    minCash: 6_000,
    minReputation: 5,
    retrofit: ['ch1-mos-logic-array', 'ch1-core-expansion-frame'],
    obsolete: ['ch1-discrete-transistor-bank', 'ch1-ssi-logic-card'],
  },
  {
    eraId: 'ch2-g2',
    nameKey: 'campaign.ch2.g2.goal',
    research: ['ch2-sixteen-bit-integration', 'ch2-open-bus', 'ch2-ethernet-csma'],
    benchmarks: benchmarks(2, 200_000, 150),
    completedTaskTags: ['CH2-OFFICE', 'CH2-NETWORK'],
    minCash: 10_000,
    minReputation: 7,
    retrofit: ['ch2-eight-bit-cpu', 'ch2-home-computer'],
    obsolete: ['ch2-four-bit-cpu', 'ch1-mos-logic-array'],
  },
  {
    eraId: 'ch2-g3',
    nameKey: 'campaign.ch2.g3.goal',
    // 32-bit integration requires the G4 CAD project.
    research: ['ch2-hard-disk-servo', 'ch2-cache-hierarchy'],
    benchmarks: benchmarks(3, 1_250_000, 180),
    completedTaskTags: ['CH2-BANKING', 'CH2-VECTOR'],
    minCash: 18_000,
    minReputation: 9,
    retrofit: ['ch2-personal-computer', 'ch2-ethernet-adapter'],
    obsolete: ['ch2-eight-bit-cpu', 'ch2-home-computer', 'ch2-floppy-drive'],
  },
  {
    eraId: 'ch2-g4',
    nameKey: 'campaign.ch2.g4.goal',
    // The instruction pipeline requires the G5 vector project.
    research: ['ch2-cmos-workstation', 'ch2-virtual-memory', 'ch2-thirty-two-bit-integration'],
    benchmarks: benchmarks(4, 2_500_000, 180),
    completedTaskTags: ['CH2-CAD'],
    minCash: 25_000,
    minReputation: 11,
    retrofit: ['ch2-sixteen-bit-cpu', 'ch2-personal-computer'],
    obsolete: ['ch2-eight-bit-cpu', 'ch2-dram-1k', 'ch2-floppy-drive'],
  },
  {
    eraId: 'ch2-g5',
    nameKey: 'campaign.ch2.g5.goal',
    research: ['ch2-instruction-pipeline', 'ch2-on-chip-cache', 'ch2-blueprint-library'],
    anyResearch: ['ch2-risc-specialization', 'ch2-cisc-specialization'],
    benchmarks: benchmarks(5, 4_500_000, 240),
    // Track Workload Suite coverage with completed projects until suite certification is available.
    completedTaskTags: ['CH2-WORKLOAD-COMPUTE', 'CH2-WORKLOAD-RAM', 'CH2-NETWORK', 'CH2-CAD'],
    minCash: 34_000,
    minReputation: 13,
    retrofit: ['ch2-personal-computer'],
    obsolete: ['ch2-eight-bit-cpu', 'ch2-sixteen-bit-cpu'],
  },
] as const satisfies readonly GenerationGoalDef[];
