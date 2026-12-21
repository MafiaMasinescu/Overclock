import type { MetaUpgradeDef } from '../../../content/schema';
import { finite, integer, list, record, ref, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import { CHALLENGE_IDS, type MetaProfile } from './profile';
import { META_TUNING as tuning } from './tuning';

interface SaveCatalog {
  upgradeById: ReadonlyMap<string, MetaUpgradeDef>;
  eraIds: readonly string[];
  stageIds: readonly string[];
  validatedWork: number;
  taskId: string;
  missingPrerequisite: (def: MetaUpgradeDef, profile: MetaProfile, upgrades: readonly MetaUpgradeDef[]) => boolean;
}

const challengeIds = new Set<string>(CHALLENGE_IDS);
const failures = new Set(['dev', 'grant-cap', 'spend-cap', 'power-cap', 'overclock', 'game-over']);

export function validateMetaSave(state: GameState, catalog: SaveCatalog): void {
  if (state.systems.meta === undefined) return;
  const saved = record(state.systems.meta, 'meta');
  // Achievements already used this section before the epilog system shipped.
  if (saved.profile === undefined && saved.run === undefined) return;
  const profile = record(saved.profile, 'meta.profile');
  const run = record(saved.run, 'meta.run');
  const { upgradeById, eraIds, stageIds, validatedWork, taskId } = catalog;
  const upgrades = [...upgradeById.values()];

  function checkUpgrades(value: unknown, path: string): void {
    const owned = record(value, path);
    for (const [id, level] of Object.entries(owned)) {
      const def = upgradeById.get(id);
      requireSave(def, path);
      integer(level, `${path}.${id}`, 1, def.repeatable ? tuning.endless.maxLevel : 1);
      requireSave(!catalog.missingPrerequisite(def, { ownedUpgrades: owned } as MetaProfile, upgrades), path);
    }
  }

  function checkDataset(value: unknown, path: string, currentRun: boolean): void {
    const data = record(value, path);
    const stages = list(data.stageIds, `${path}.stageIds`);
    requireSave(data.taskId === taskId && data.validatedWork === validatedWork &&
      stages.length === stageIds.length && stages.every((id, i) => id === stageIds[i]), path);
    finite(data.stability, `${path}.stability`, 0, 1);
    finite(data.facilityPowerW, `${path}.facilityPowerW`, 0);
    integer(data.completedTick, `${path}.completedTick`, 0, currentRun ? state.tick : Number.MAX_SAFE_INTEGER);
    finite(data.seed, `${path}.seed`);
    requireSave(!currentRun || data.seed === state.seed, `${path}.seed`);
    requireSave(typeof data.onTime === 'boolean' &&
      (data.provenance === 'observed' ||
        (data.provenance === 'legacy' && !data.onTime && data.stability === 0 && data.facilityPowerW === 0)), path);
  }

  integer(profile.insights, 'meta.profile.insights', 0, tuning.insights.totalMax * (CHALLENGE_IDS.length + 1));
  integer(profile.resetCount, 'meta.profile.resetCount');
  checkUpgrades(profile.ownedUpgrades, 'meta.profile.ownedUpgrades');
  if (profile.notebook !== undefined) {
    requireSave(Object.hasOwn(profile.ownedUpgrades as object, 'boundary-notebook'), 'meta.profile.notebook');
    checkDataset(profile.notebook, 'meta.profile.notebook', false);
  }
  const completed = list(profile.completedChallenges, 'meta.profile.completedChallenges');
  const best = record(profile.localBest, 'meta.profile.localBest');
  requireSave(new Set(completed).size === completed.length && Object.keys(best).length === completed.length,
    'meta.profile.completedChallenges');
  for (const value of completed) {
    const id = ref(value, challengeIds, 'meta.profile.completedChallenges');
    const result = record(best[id], 'meta.profile.localBest result');
    const score = finite(result.score, 'meta.profile.localBest.score', 0);
    if (id === 'compute-cup' || id === 'speedrun-generation') requireSave(score > 0, 'meta.profile.localBest.score');
    if (id === 'low-power') requireSave(score <= tuning.lowPowerCapW, 'meta.profile.localBest.score');
    if (id === 'no-overclock') requireSave(score <= 1, 'meta.profile.localBest.score');
    if (id === 'fixed-budget') requireSave(score <= validatedWork, 'meta.profile.localBest.score');
    finite(result.seed, 'meta.profile.localBest.seed');
    integer(result.completedTick, 'meta.profile.localBest.completedTick');
  }
  for (const [id, score] of Object.entries(record(profile.paidBest, 'meta.profile.paidBest'))) {
    requireSave(id === 'standard' || completed.includes(id), 'meta.profile.paidBest');
    integer(score, 'meta.profile.paidBest score', 1, tuning.insights.totalMax);
  }

  checkUpgrades(run.startingUpgrades, 'meta.run.startingUpgrades');
  for (const [id, level] of Object.entries(run.startingUpgrades as Record<string, number>)) {
    requireSave(level <= (profile.ownedUpgrades as Record<string, number>)[id]!, 'meta.run.startingUpgrades');
  }
  const count = integer(run.stageCount, 'meta.run.stageCount', 0, stageIds.length);
  requireSave(typeof run.resetConfirmed === 'boolean', 'meta.run.resetConfirmed');
  if (run.telemetryWarnings !== undefined) {
    const warnings = list(run.telemetryWarnings, 'meta.run.telemetryWarnings');
    requireSave(new Set(warnings).size === warnings.length &&
      warnings.every((warning) => ['heat', 'stability', 'queue'].some((kind) => kind === warning)),
    'meta.run.telemetryWarnings');
  }
  if (run.singularity === null) {
    requireSave(!run.resetConfirmed && count < stageIds.length, 'meta.run.singularity');
  } else {
    requireSave(count === stageIds.length, 'meta.run.stageCount');
    checkDataset(run.singularity, 'meta.run.singularity', true);
  }
  const stats = record(run.stats, 'meta.run.stats');
  const elapsed = finite(stats.elapsedActiveMs, 'meta.run.stats.elapsedActiveMs', 0, Number.MAX_SAFE_INTEGER);
  const peak = finite(stats.peakPowerW, 'meta.run.stats.peakPowerW', 0);
  const recordFlops = finite(stats.recordUsefulFlops, 'meta.run.stats.recordUsefulFlops', 0);
  const grants = finite(stats.extraGrants, 'meta.run.stats.extraGrants', 0);
  const spent = finite(stats.spent, 'meta.run.stats.spent', 0);
  const splits = list(stats.transitionTimes, 'meta.run.stats.transitionTimes');
  requireSave(splits.length <= eraIds.length, 'meta.run.stats.transitionTimes');
  let time = 0;
  for (const [index, raw] of splits.entries()) {
    const split = record(raw, 'meta.run.stats.transitionTimes split');
    requireSave(split.eraId === eraIds[index], 'meta.run.stats.transitionTimes.eraId');
    time = finite(split.elapsedActiveMs, 'meta.run.stats.transitionTimes.elapsedActiveMs', time, elapsed);
  }
  if (run.challenge === null) {
    requireSave(!elapsed && !grants && !spent && !splits.length, 'meta.run.stats');
    return;
  }
  const challenge = record(run.challenge, 'meta.run.challenge');
  const id = ref(challenge.id, challengeIds, 'meta.run.challenge.id');
  if (id === 'compute-cup' || id === 'fixed-budget') {
    requireSave(Object.keys(run.startingUpgrades as object).length === 0, 'meta.run.startingUpgrades');
  }
  requireSave(id === 'speedrun-generation' || elapsed === 0, 'meta.run.stats.elapsedActiveMs');
  requireSave(id === 'fixed-budget' || (!grants && !spent), 'meta.run.stats.cash');
  if (challenge.status === 'failed') {
    ref(challenge.failure, failures, 'meta.run.challenge.failure');
    return;
  }
  requireSave(challenge.failure === undefined && (challenge.status === 'active' || challenge.status === 'completed'),
    'meta.run.challenge.status');
  if (id === 'low-power') requireSave(peak <= tuning.lowPowerCapW, 'meta.run.stats.peakPowerW');
  if (id === 'fixed-budget') requireSave(grants <= tuning.fixedBudgetGrantCap && spent <= tuning.fixedBudgetSpendCap, 'meta.run.stats.cash');
  if (challenge.status === 'completed') {
    requireSave(completed.includes(id) && run.singularity !== null && splits.length === eraIds.length,
      'meta.run.challenge.status');
    if (id === 'compute-cup') requireSave(recordFlops > 0, 'meta.run.stats.recordUsefulFlops');
    if (id === 'speedrun-generation') requireSave(elapsed > 0, 'meta.run.stats.elapsedActiveMs');
  }
}
