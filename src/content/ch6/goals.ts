import type { GenerationGoalDef } from '../schema';

export const CH6_GOALS = [
  {
    eraId: 'ch6-g1',
    nameKey: 'campaign.ch6.g1.goal',
    research: ['ch6-architecture-charter'],
    anyResearch: ['ch6-photonic-interconnect', 'ch6-cim-calibration'],
    benchmarks: [{ id: 'ch6-g1-stability', durationSec: 120, minAvgUsefulFlops: 7e9, forbidShutdown: true }],
    minCash: 10_000_000,
    minReputation: 56,
    retrofit: ['ch5-cluster-fabric', 'ch5-immersion-tank'],
    obsolete: ['ch5-ai-gpu-node'],
  },
  {
    eraId: 'ch6-g2',
    nameKey: 'campaign.ch6.g2.goal',
    // Continue the G1 architecture or add a branch available in G2.
    anyResearch: ['ch6-optical-coherence', 'ch6-cim-drift-correction', 'ch6-wafer-redundancy', 'ch6-neuromorphic-circuits'],
    benchmarks: [{ id: 'ch6-g2-throughput', durationSec: 150, minAvgUsefulFlops: 1.2e10, forbidShutdown: true }],
    minCash: 14_000_000,
    minReputation: 62,
    retrofit: ['ch5-chiplet-accelerator', 'ch6-optical-switch'],
    obsolete: ['ch5-hbm-stack'],
  },
  {
    eraId: 'ch6-g3',
    nameKey: 'campaign.ch6.g3.goal',
    // The cryogenic trial and thermal path prepare the G4 cooling and routing research.
    research: ['ch6-vertical-thermal-path'],
    anyResearch: ['ch6-optical-coherence', 'ch6-cim-drift-correction', 'ch6-neuro-compiler', 'ch6-wafer-repair-map', 'ch6-cryo-cycle-control'],
    completedTaskTags: ['CRYOGENIC'],
    // The workload suite (two of climate/drug/fusion) and 12% power reserve need new checks.
    benchmarks: [{ id: 'ch6-g3-thermal-stability', durationSec: 180, minAvgUsefulFlops: 14e9, forbidShutdown: true }],
    minCash: 18_000_000,
    minReputation: 68,
    retrofit: ['ch5-campus-substation', 'ch5-water-reclaim'],
    obsolete: ['ch5-ai-gpu-node', 'ch5-hbm-stack'],
  },
  {
    eraId: 'ch6-g4',
    nameKey: 'campaign.ch6.g4.goal',
    // Integration needs G5 task evidence. Planetary certification and
    // architecture-dependent obsolescence need the architecture feature.
    research: ['ch6-hybrid-scheduler', 'ch6-water-material-audit'],
    minCash: 18_000_000,
    minReputation: 74,
    retrofit: ['ch6-optical-fabric', 'ch5-campus-substation'],
    obsolete: ['ch5-chiplet-accelerator'],
  },
] as const satisfies readonly GenerationGoalDef[];
