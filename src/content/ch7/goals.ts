import type { GenerationGoalDef } from '../schema';

export const CH7_GOALS = [
  {
    eraId: 'ch7-g1',
    nameKey: 'campaign.ch7.g1.goal',
    research: ['ch7-qubit-charter', 'ch7-classical-control', 'ch7-gate-calibration'],
    anyResearch: ['ch7-superconducting-circuits', 'ch7-ion-trapping', 'ch7-photonic-circuits', 'ch7-neutral-atom-control'],
    completedTaskTags: ['CH7-G1-HYBRID'],
    // The host queue and coherence checks need quantum telemetry.
    benchmarks: [{ id: 'ch7-g1-stability', durationSec: 180, minAvgUsefulFlops: 16e9, forbidShutdown: true }],
    minCash: 7_000_000,
    minReputation: 78,
    retrofit: ['ch6-cryogenic-stage', 'ch6-optical-fabric'],
    obsolete: ['ch6-superconducting-test'],
  },
  {
    eraId: 'ch7-g2',
    nameKey: 'campaign.ch7.g2.goal',
    research: ['ch7-logical-qubits', 'ch7-syndrome-decoding'],
    anyResearch: ['ch7-quantum-chemistry', 'ch7-optimization-workflows'],
    // Require both workloads. The one-logical-qubit demonstration and error threshold need QPU metrics.
    completedTaskTags: ['CH7-G2-CHEMISTRY', 'CH7-G2-OPTIMIZATION'],
    minCash: 12_000_000,
    minReputation: 86,
    retrofit: ['ch7-classical-control-rack', 'ch6-global-orchestrator'],
    obsolete: ['ch6-cryogenic-stage'],
  },
  {
    eraId: 'ch7-g3',
    nameKey: 'campaign.ch7.g3.goal',
    research: ['ch7-rack-integration', 'ch7-hybrid-workflows'],
    completedTaskTags: ['CH7-G3-PLASMA', 'CH7-G3-CLIMATE'],
    // Certify the local alternative. Readout stability and 15% power reserve need new metrics.
    benchmarks: [{ id: 'ch7-g3-local-stability', durationSec: 240, minAvgUsefulFlops: 32e9, forbidShutdown: true }],
    minCash: 20_000_000,
    minReputation: 96,
    retrofit: ['ch7-quantum-network-gateway', 'ch6-immersion-cryo'],
    obsolete: ['ch7-coherence-monitor'],
  },
  {
    eraId: 'ch7-g4',
    nameKey: 'campaign.ch7.g4.goal',
    research: ['ch7-fault-tolerant-fabric', 'ch7-heat-rejection', 'ch7-singularity-archive'],
    // The physical-to-logical ratio, heat budget and archive reproducibility need dedicated certification.
    completedTaskTags: ['CH7-FAULT-SUITE', 'CH7-ARCHIVE'],
    minCash: 32_000_000,
    minReputation: 110,
    retrofit: ['ch7-thermal-recovery-plant', 'ch7-reversible-logic'],
  },
] as const satisfies readonly GenerationGoalDef[];
