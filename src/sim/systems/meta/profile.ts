import type { GameState } from '../../state';
import { META_TUNING as tuning } from './tuning';

export const CHALLENGE_IDS = [
  'compute-cup', 'fixed-budget', 'low-power', 'no-overclock', 'speedrun-generation',
] as const;
export type ChallengeId = typeof CHALLENGE_IDS[number];
export type InsightCategory = 'standard' | ChallengeId;

export interface SingularityData {
  taskId: string;
  stageIds: string[];
  validatedWork: number;
  stability: number;
  facilityPowerW: number;
  onTime: boolean;
  completedTick: number;
  seed: number;
  provenance: 'observed' | 'legacy';
}

export interface LocalResult {
  score: number;
  seed: number;
  completedTick: number;
}

export interface MetaProfile {
  insights: number;
  ownedUpgrades: Record<string, number>;
  completedChallenges: ChallengeId[];
  localBest: Partial<Record<ChallengeId, LocalResult>>;
  paidBest: Partial<Record<InsightCategory, number>>;
  resetCount: number;
  notebook?: SingularityData;
}

export type ChallengeFailure = 'dev' | 'grant-cap' | 'spend-cap' | 'power-cap' | 'overclock' | 'game-over';

export interface MetaRun {
  startingUpgrades: Record<string, number>;
  challenge: { id: ChallengeId; status: 'active' | 'completed' | 'failed'; failure?: ChallengeFailure } | null;
  stats: {
    elapsedActiveMs: number;
    transitionTimes: { eraId: string; elapsedActiveMs: number }[];
    recordUsefulFlops: number;
    peakPowerW: number;
    extraGrants: number;
    spent: number;
  };
  stageCount: number;
  singularity: SingularityData | null;
  resetConfirmed: boolean;
  telemetryWarnings?: ('heat' | 'stability' | 'queue')[];
}

export interface MetaState {
  profile: MetaProfile;
  run: MetaRun;
}

export function readMeta(state: GameState): MetaState | undefined {
  const section = state.systems.meta as Partial<MetaState> | undefined;
  return section?.profile && section.run ? section as MetaState : undefined;
}

export function initMeta(state: GameState, options: MetaStartOptions = {}): MetaState {
  const profile: MetaProfile = options.metaProfile ? structuredClone(options.metaProfile) : {
    insights: 0, ownedUpgrades: {}, completedChallenges: [], localBest: {}, paidBest: {}, resetCount: 0,
  };
  const challenge = options.challengeId;
  const run: MetaRun = {
    // Both ranked starts have fixed configurations. Block starting cash and later meta grants there.
    startingUpgrades: challenge === 'compute-cup' || challenge === 'fixed-budget' ? {} : { ...profile.ownedUpgrades },
    challenge: challenge ? { id: challenge, status: 'active' } : null,
    stats: { elapsedActiveMs: 0, transitionTimes: [], recordUsefulFlops: 0, peakPowerW: 0, extraGrants: 0, spent: 0 },
    stageCount: 0, singularity: null, resetConfirmed: false,
  };
  Object.assign(state.systems.meta ??= {}, { profile, run });
  return { profile, run };
}

export interface MetaStartOptions {
  readonly metaProfile?: MetaProfile;
  readonly challengeId?: ChallengeId;
}

export interface MetaEffects {
  preserveBlueprints: boolean;
  preserveBenchmarkBook: boolean;
  startingCash: number;
  startingResearchData: number;
  startingDiagnosticData: number;
  extraTaskSlots: number;
  salvageFactor: number;
  retrofitCostFactor: number;
  retrofitDowntimeFactor: number;
  automationGenerationsEarlier: number;
  blueprintGenerationsEarlier: number;
  telemetryLeadSec: number;
  unlockRecoveryGrants: boolean;
  documentedExperimentRetryBonus: number;
  preserveHybridScheduler: boolean;
  preserveEncyclopedia: boolean;
  preserveSingularityMetadata: boolean;
  sustainedComputeFactor: number;
}

export function collectMetaEffects(profile: Pick<MetaProfile, 'ownedUpgrades'>): MetaEffects {
  const owned = (id: string) => Object.hasOwn(profile.ownedUpgrades, id) && profile.ownedUpgrades[id]! > 0;
  return {
    preserveBlueprints: owned('persistent-archive'),
    preserveBenchmarkBook: owned('persistent-archive'),
    startingCash: owned('starting-grant') ? tuning.startingCash : 0,
    startingResearchData: owned('methodology-lab') ? tuning.startingResearchData : 0,
    startingDiagnosticData: owned('methodology-lab') ? tuning.startingDiagnosticData : 0,
    extraTaskSlots: owned('parallel-contracts') ? tuning.extraTaskSlots : 0,
    salvageFactor: owned('improved-salvage') ? tuning.salvageFactor : 1,
    retrofitCostFactor: owned('standardized-retrofit') ? tuning.retrofitCostFactor : 1,
    retrofitDowntimeFactor: owned('standardized-retrofit') ? tuning.retrofitDowntimeFactor : 1,
    automationGenerationsEarlier: owned('early-automation') ? tuning.earlyAutomationGenerations : 0,
    blueprintGenerationsEarlier: owned('blueprint-workshop') ? tuning.earlyBlueprintGenerations : 0,
    telemetryLeadSec: owned('predictive-telemetry') ? tuning.telemetryLeadSec : 0,
    unlockRecoveryGrants: owned('recovery-grants'),
    documentedExperimentRetryBonus: owned('reproducible-calibration') ? tuning.experimentRetryChanceBonus : 0,
    preserveHybridScheduler: owned('hybrid-scheduler'),
    preserveEncyclopedia: owned('boundary-notebook'),
    preserveSingularityMetadata: owned('boundary-notebook'),
    sustainedComputeFactor: 1 + Math.min(tuning.endless.maxLevel, profile.ownedUpgrades['endless-insight'] ?? 0) *
      tuning.endless.extraComputeFractionPerLevel,
  };
}

export function readRunMetaEffects(state: GameState): MetaEffects {
  return collectMetaEffects({ ownedUpgrades: readMeta(state)?.run.startingUpgrades ?? {} });
}

export function computeInsights(state: GameState) {
  const meta = readMeta(state);
  const result = meta?.run.singularity;
  const challenge = meta?.run.challenge;
  const category: InsightCategory | null = result && !state.flags.dev && !state.flags.devEverUsed
    ? challenge ? challenge.status === 'completed' ? challenge.id : null : 'standard'
    : null;
  const { base, workPerInsight, stabilityMax, onTime, totalMax } = tuning.insights;
  const validatedWork = result ? Math.floor(result.validatedWork / workPerInsight) : 0;
  const stability = result ? Math.floor(result.stability * stabilityMax) : 0;
  const deadline = result?.onTime ? onTime : 0;
  const score = result ? Math.min(totalMax, base + validatedWork + stability + deadline) : 0;
  const previousBest = category ? meta?.profile.paidBest[category] ?? 0 : 0;
  return { category, base: result ? base : 0, validatedWork, stability, deadline, score, previousBest,
    award: category ? Math.max(0, score - previousBest) : 0 };
}

export function challengeStartOptions(seed: number, challengeId?: ChallengeId) {
  return challengeId === 'compute-cup'
    ? { seed: tuning.computeCupSeed, difficulty: 'normal' as const, plugboard: true }
    : { seed };
}

export function buildNextRun(state: GameState, options: { seed?: number; challengeId?: ChallengeId } = {}) {
  const meta = readMeta(state);
  if (!meta?.run.resetConfirmed || !meta.run.singularity) return undefined;
  const profile = structuredClone(meta.profile);
  const preview = computeInsights(state);
  profile.insights += preview.award;
  if (preview.category) profile.paidBest[preview.category] = Math.max(preview.previousBest, preview.score);
  profile.resetCount += 1;
  if (!state.flags.dev && !state.flags.devEverUsed && collectMetaEffects(profile).preserveSingularityMetadata) {
    profile.notebook = structuredClone(meta.run.singularity);
  }
  const achievements = (state.systems.meta as { achievements?: { unlocked: string[] } }).achievements;
  return {
    profile,
    startOptions: {
      ...challengeStartOptions(options.seed ?? state.seed, options.challengeId),
      metaProfile: profile,
      ...(options.challengeId && { challengeId: options.challengeId }),
      ...(achievements && { achievementMeta: structuredClone(achievements) }),
    },
  };
}
