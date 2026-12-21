import type { BenchmarkDef, GenerationGoalDef } from '../schema';

function peak(generation: number, minAvgUsefulFlops: number): BenchmarkDef {
  return { id: `ch3-g${generation}-peak`, durationSec: 15, minAvgUsefulFlops, forbidShutdown: true };
}

function sustained(generation: number, durationSec: number): BenchmarkDef {
  return { id: `ch3-g${generation}-sustained`, durationSec, forbidShutdown: true };
}

export const CH3_GOALS = [
  {
    eraId: 'ch3-g1',
    nameKey: 'campaign.ch3.g1.goal',
    research: ['ch3-out-of-order', 'ch3-sdram', 'ch3-switched-ethernet'],
    benchmarks: [peak(1, 7_000_000), sustained(1, 180)],
    completedTaskTags: ['CH3-SDRAM', 'CH3-TRAFFIC'],
    minCash: 28_000,
    minReputation: 14,
    retrofit: ['ch2-workstation', 'ch2-hard-disk'],
    obsolete: ['ch2-eight-bit-cpu', 'ch2-sixteen-bit-cpu', 'ch2-floppy-drive'],
  },
  {
    eraId: 'ch3-g2',
    nameKey: 'campaign.ch3.g2.goal',
    research: ['ch3-raid', 'ch3-rack-engineering', 'ch3-web-hosting'],
    benchmarks: [peak(2, 12_000_000), sustained(2, 210)],
    completedTaskTags: ['CH3-HOSTING', 'CH3-RAID'],
    minCash: 55_000,
    minReputation: 17,
    retrofit: ['ch3-web-server', 'ch2-vector-coprocessor'],
    obsolete: ['ch2-home-computer', 'ch2-personal-computer', 'ch2-spreadsheet-terminal', 'ch2-arcade-console'],
  },
  {
    eraId: 'ch3-g3',
    nameKey: 'campaign.ch3.g3.goal',
    research: ['ch3-san', 'ch3-search-index'],
    anyResearch: ['ch3-beowulf-cluster', 'ch3-smp'],
    benchmarks: [peak(3, 28_000_000), sustained(3, 240)],
    completedTaskTags: ['CH3-SCALE', 'CH3-SEARCH'],
    minCash: 95_000,
    minReputation: 20,
    obsolete: ['ch2-ethernet-adapter'],
  },
  {
    eraId: 'ch3-g4',
    nameKey: 'campaign.ch3.g4.goal',
    research: ['ch3-virtualization', 'ch3-grid-scheduler', 'ch3-power-wall', 'ch3-rack-replication'],
    benchmarks: [peak(4, 42_000_000), sustained(4, 300)],
    // Project completions and the sustained benchmark cover the Workload Suite until it is implemented.
    completedTaskTags: ['CH3-WEB-RECOVERY', 'CH3-RAID', 'CH3-GRID'],
    minCash: 145_000,
    minReputation: 24,
    retrofit: ['ch3-beowulf-node'],
  },
] as const satisfies readonly GenerationGoalDef[];
