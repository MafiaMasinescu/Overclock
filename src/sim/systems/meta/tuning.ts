/** Initial balance values for playtesting. */
export const META_TUNING = {
  // Only award the difference over the profile's paid best for each eligible run category.
  // A repeated result earns zero. Challenge categories only pay after a valid finish.
  insights: { base: 9, workPerInsight: 150_000_000_000, stabilityMax: 8, onTime: 3, totalMax: 30 },
  endless: { maxLevel: 10, extraComputeFractionPerLevel: 0.0025 },
  startingCash: 750,
  startingResearchData: 20,
  startingDiagnosticData: 10,
  extraTaskSlots: 1,
  salvageFactor: 1.15,
  retrofitCostFactor: 0.9,
  earlyAutomationGenerations: 1,
  earlyBlueprintGenerations: 1,
  telemetryLeadSec: 5,
  experimentRetryChanceBonus: 0.05,
  computeCupSeed: 42,
  // Normal earned contract income and refunds stay available. This cap is for extra grants.
  fixedBudgetGrantCap: 0,
  fixedBudgetSpendCap: 1_500_000_000,
  // Chapters 0–7, then the epilog. Allow the mandatory layouts with limited expansion headroom.
  lowPowerCapW: [20_000, 32_000, 40_000, 75_000, 360_000, 475_000, 2_800_000, 6_700_000, 7_000_000],
  speedrunTargetSec: 7_200,
} as const;
