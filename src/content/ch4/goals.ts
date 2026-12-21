import type { BenchmarkDef, GenerationGoalDef } from '../schema';

// Sustain half the generation's peak threshold over the longer run.
function benchmarks(generation: number, peakFlops: number, sustainedSec: number): readonly BenchmarkDef[] {
  return [
    { id: `ch4-g${generation}-peak`, durationSec: 15, minAvgUsefulFlops: peakFlops, forbidShutdown: true },
    { id: `ch4-g${generation}-sustained`, durationSec: sustainedSec, minAvgUsefulFlops: peakFlops / 2, forbidShutdown: true },
  ];
}

export const CH4_GOALS = [
  {
    eraId: 'ch4-g1',
    nameKey: 'campaign.ch4.g1.goal',
    research: ['ch4-thread-scheduling', 'ch4-memory-parallelism', 'ch4-vectorization'],
    benchmarks: benchmarks(1, 85_000_000, 300),
    completedTaskTags: ['CH4-MULTICORE', 'CH4-MEMORY-CONTENTION'],
    minCash: 170_000,
    minReputation: 25,
    retrofit: ['ch3-smp-server', 'ch3-3d-gpu'],
    obsolete: ['ch3-superscalar-cpu', 'ch3-out-of-order-cpu'],
  },
  {
    eraId: 'ch4-g2',
    nameKey: 'campaign.ch4.g2.goal',
    research: ['ch4-gpu-compute', 'ch4-solid-state-storage', 'ch4-mobile-services'],
    benchmarks: benchmarks(2, 160_000_000, 360),
    completedTaskTags: ['GPGPU', 'SSD', 'MOBILE'],
    minCash: 245_000,
    minReputation: 28,
    retrofit: ['ch4-gpu-compute', 'ch3-virtualization-host'],
    obsolete: ['ch2-hard-disk'],
  },
  {
    eraId: 'ch4-g3',
    nameKey: 'campaign.ch4.g3.goal',
    // Repeatable services are absent from completedTaskTags. Social video research requires the service's evidence.
    research: ['ch4-cloud-virtualization', 'ch4-mapreduce', 'ch4-campus-grid', 'ch4-pue-telemetry', 'ch4-social-video'],
    benchmarks: benchmarks(3, 260_000_000, 420),
    completedTaskTags: ['MAPREDUCE', 'PUE'],
    minCash: 340_000,
    minReputation: 32,
    retrofit: ['ch4-mapreduce-pool', 'ch4-gpu-compute'],
  },
  {
    eraId: 'ch4-g4',
    nameKey: 'campaign.ch4.g4.goal',
    research: ['ch4-deep-learning', 'ch4-fpga-acceleration', 'ch4-energy-aware-scheduler', 'ch4-deep-learning-pipeline'],
    benchmarks: benchmarks(4, 520_000_000, 480),
    // Training and the campus SLA audit are the supported checks pending the full Workload Suite.
    completedTaskTags: ['DEEP-LEARNING', 'CARBON'],
    minCash: 520_000,
    minReputation: 38,
    retrofit: ['ch4-deep-learning-accelerator', 'ch4-fpga-service'],
  },
] as const satisfies readonly GenerationGoalDef[];
