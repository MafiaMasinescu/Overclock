import type { GenerationGoalDef } from '../schema';

export const CH5_GOALS = [
  {
    eraId: 'ch5-g1',
    nameKey: 'campaign.ch5.g1.goal',
    research: ['ch5-training-profiling', 'ch5-inference-serving'],
    // Benchmark rates are FLOP/s. The training contract supplies the rate threshold.
    // The inference p95 target (< 5 s) is pending workload latency metrics.
    benchmarks: [{ id: 'training-stability', durationSec: 90, minAvgUsefulFlops: 220_000_000, forbidShutdown: true }],
    minCash: 7_500_000,
    minReputation: 30,
    retrofit: ['ch4-campus-grid', 'ch4-free-cooling'],
  },
  {
    eraId: 'ch5-g2',
    nameKey: 'campaign.ch5.g2.goal',
    research: ['ch5-fabric-topology', 'ch5-hbm-supply'],
    anyResearch: ['ch5-direct-liquid', 'ch5-air-optimization', 'ch5-immersion-cooling'],
    // Use the entry compute rate as the minimum sustained load for the cooling check.
    // Fabric throughput (>= 620,000) and concurrent inference need workload metrics.
    benchmarks: [{ id: 'ch5-cooling-stability', durationSec: 120, minAvgUsefulFlops: 42_000_000, forbidShutdown: true }],
    minCash: 8_100_000,
    minReputation: 38,
    retrofit: ['ch5-direct-liquid-cooling', 'ch4-campus-grid'],
    obsolete: ['ch4-hot-cold-aisle'],
  },
  {
    eraId: 'ch5-g3',
    nameKey: 'campaign.ch5.g3.goal',
    research: ['ch5-chiplet-package', 'ch5-onsite-power', 'ch5-fabric-collectives'],
    // Chiplet bandwidth and >= 15% power reserve are pending facility metrics.
    certifications: ['ch5-cooling-stability'],
    minCash: 9_500_000,
    minReputation: 45,
    retrofit: ['ch5-fabric-switch', 'ch5-onsite-generation'],
    obsolete: ['ch5-ai-gpu-node'],
  },
  {
    eraId: 'ch5-g4',
    nameKey: 'campaign.ch5.g4.goal',
    // Research gates the Workload Suite, multi-cluster fabric, and energy/water audit capabilities.
    research: ['ch5-multicluster-fabric', 'ch5-grid-orchestration', 'ch5-water-reporting'],
    minCash: 10_000_000,
    minReputation: 52,
    retrofit: ['ch5-fabric-switch', 'ch5-campus-substation'],
    obsolete: ['ch5-hbm-stack', 'ch5-ai-gpu-node'],
  },
] as const satisfies readonly GenerationGoalDef[];
