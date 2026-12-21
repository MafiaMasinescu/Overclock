/** Initial balance values for playtesting. */
export const META_TUNING = {
  // Only award the difference over the profile's paid best for each eligible run category.
  // A repeated result earns zero. Challenge categories only pay after a valid finish.
  insights: { base: 9, workPerInsight: 300_000_000_000, stabilityMax: 8, onTime: 3, totalMax: 30 },
  endless: { maxLevel: 10, extraComputeFractionPerLevel: 0.0025 },
  startingCash: 750,
  startingResearchData: 20,
  startingDiagnosticData: 10,
  extraTaskSlots: 1,
  salvageFactor: 1.15,
  retrofitCostFactor: 0.9,
  retrofitDowntimeFactor: 0.9,
  earlyAutomationGenerations: 1,
  earlyBlueprintGenerations: 1,
  telemetryLeadSec: 5,
  experimentRetryChanceBonus: 0.05,
  computeCupSeed: 42,
  // Normal earned contract income and refunds stay available. This cap is for extra grants.
  fixedBudgetGrantCap: 0,
  fixedBudgetSpendCap: 1_500_000_000,
  lowPowerCapW: 150_000,
  speedrunTargetSec: 7_200,
} as const;
