import type { ChallengeDef, MetaUpgradeDef, TaskDef } from '../../../content/schema';
import type { Command, CommandHandlers } from '../../commands';
import { knownIds } from '../../save-validation';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { HW_TUNING, type HardwareMetrics } from '../hardware';
import { estimateFinish, readTaskState } from '../tasks';
import { betterResult, failChallenge, guardChallengeCommand, META_ERRORS, nonnegative, reject } from './challenges';
import {
  CHALLENGE_IDS, computeInsights, initMeta, readMeta, readRunMetaEffects, type ChallengeId, type MetaProfile,
} from './profile';
import { META_TUNING as tuning } from './tuning';
import type { CommandImpact } from './challenges';

export * from './challenges';
export * from './profile';
export { META_TUNING } from './tuning';

export const META_FEATURES = {
  singularity: 'singularity-data-project',
  reset: 'boundary-reset',
} as const;

export function updatePredictiveTelemetry(
  state: GameState, ctx: SimContext, previousTemp: number, previousStability: number, metrics: HardwareMetrics, dt: number,
): void {
  const run = readMeta(state)?.run;
  if (!run || dt <= 0) return;
  const leadSec = readRunMetaEffects(state).telemetryLeadSec;
  if (!leadSec) return;
  const forecast = (previous: number, now: number) => now + (now - previous) * leadSec / dt;
  const warnings: NonNullable<typeof run.telemetryWarnings> = [];
  if (forecast(previousTemp, metrics.maxTempC) >= HW_TUNING.thermal.shutdownC) warnings.push('heat');
  if (forecast(previousStability, metrics.factors.stability) < HW_TUNING.limitingThreshold) warnings.push('stability');
  if (readTaskState(state)?.active.some((task) => !task.held && task.deadlineAt !== null &&
      estimateFinish(state, task.taskId) + leadSec >= task.deadlineAt - state.simSeconds)) warnings.push('queue');
  for (const warning of warnings) {
    if (!run.telemetryWarnings?.includes(warning)) ctx.emit('meta/telemetry-warning', { warning, leadSec });
  }
  run.telemetryWarnings = warnings;
}

export interface MetaDependencies {
  readonly upgrades: readonly MetaUpgradeDef[];
  readonly challenges: readonly ChallengeDef[];
  readonly capstone: TaskDef;
  /** Player generation IDs in campaign order, including the final epilog. */
  readonly eraIds: readonly string[];
  readonly readEra: (state: GameState) => string;
  readonly readChapter: (state: GameState) => number;
  readonly hasFeature: (state: GameState, feature: string) => boolean;
  readonly campaignFinished: (state: GameState) => boolean;
  readonly readTelemetry: (state: GameState) => { facilityPowerW: number; stability: number; overclocked: boolean };
  /** Recovers a Landauer run finished while its project feature was respecced away. */
  readonly capstonePreviouslyCompleted?: (state: GameState) => boolean;
}

type Upgrade = MetaUpgradeDef & { readonly prerequisites?: readonly string[] };

function missingPrerequisite(def: Upgrade, profile: MetaProfile, upgrades: readonly Upgrade[]): boolean {
  const required = def.id === 'endless-insight'
    ? upgrades.filter((upgrade) => !upgrade.repeatable).map((upgrade) => upgrade.id)
    : def.prerequisites ?? [];
  return required.some((id) => !Object.hasOwn(profile.ownedUpgrades, id) || profile.ownedUpgrades[id]! < 1);
}

/**
 * Register after gameplay systems and wrap their event producers with
 * achievements.observe(meta.observe(system)). Feed core events to observeEvent too.
 * The final campaign transition uses hasMetaFeature for the Boundary Reset requirement.
 * Use guardCommand for core, system and automation dispatch, and canOfferSingularity for the Landauer draw.
 *
 * Command guards use gross cash flows and conservative full facility demand
 * for changes to load, supply, or connections. New hardware (including quantum) commands
 * supply powerW whenever they can alter demand. Feed measured demand, including cooling
 * and quantum, via readTelemetry. Use canPostCashFlow at automatic payout sites, including
 * achievement cash, and recordCashFlow after actual spending or grants. Base start cash,
 * normal contract revenue and refunds are exempt. Pass raw unpaused advance() time once to
 * recordActiveTime before ticks. Call initMeta at new-game creation, and use challengeStartOptions
 * for Compute Cup settings. Apply readRunMetaEffects to consumers and honor preservation
 * flags when copying blueprint/book data. Keep benchmark certifications run-local.
 *
 * For chal-01..05 use challenge/completed as the event and resolve challenge.* from its
 * payload. chal-01 can keep its avgUsefulFlops > recordUsefulFlops comparison, now at
 * certified campaign completion. The other four can keep their existing predicates.
 */
export function createMetaSystem(deps: MetaDependencies) {
  const { capstone, upgrades, eraIds } = deps;
  const challenges = new Set(deps.challenges.map(({ id }) => id));
  const upgradeById = new Map(upgrades.map((def: Upgrade) => [def.id, def]));
  const stageIds = capstone.stages?.map(({ id }) => id) ?? [];
  const validatedWork = capstone.stages?.reduce((sum, { work }) => sum + work, 0) ?? 0;
  if (stageIds.length < 2 || validatedWork <= 0) throw new Error('meta capstone must have multiple stages');
  if (!eraIds.length || eraIds.at(-1) !== capstone.eraRange.to) throw new Error('meta capstone must be in the epilog');
  if (CHALLENGE_IDS.some((id) => !challenges.has(id))) throw new Error('meta challenge catalog is incomplete');

  const powerCap = (state: GameState) => tuning.lowPowerCapW[deps.readChapter(state)]!;
  const ensure = (state: GameState) => readMeta(state) ?? initMeta(state);
  const inProjectEra = (state: GameState) => deps.readEra(state) === capstone.eraRange.from;
  const canOfferSingularity = (state: GameState) => inProjectEra(state) &&
    deps.hasFeature(state, META_FEATURES.singularity) && !readMeta(state)?.run.singularity;
  const canReset = (state: GameState) => !!readMeta(state)?.run.singularity;
  // Singularity Data unlocks Boundary Reset.
  const hasMetaFeature = (state: GameState, feature: string) =>
    feature === META_FEATURES.reset ? canReset(state) : deps.hasFeature(state, feature);

  function sampleChallenge(state: GameState, ctx: SimContext): void {
    const meta = readMeta(state);
    if (!meta || meta.run.resetConfirmed || (meta.run.challenge && meta.run.challenge.status !== 'active')) return;
    const { facilityPowerW, overclocked } = deps.readTelemetry(state);
    if (nonnegative(facilityPowerW)) meta.run.stats.peakPowerW = Math.max(meta.run.stats.peakPowerW, facilityPowerW);
    if (!meta.run.challenge) return;
    if (state.flags.dev || state.flags.devEverUsed) return failChallenge(state, ctx, 'dev');
    if (meta.run.challenge.id === 'low-power' && facilityPowerW > powerCap(state)) {
      failChallenge(state, ctx, 'power-cap');
    }
    if (meta.run.challenge.id === 'no-overclock' && overclocked) failChallenge(state, ctx, 'overclock');
  }

  function finishChallenge(state: GameState, ctx: SimContext): void {
    const meta = readMeta(state);
    if (!meta || meta.run.resetConfirmed) return;
    const { run, profile } = meta;
    const { challenge, singularity, stats } = run;
    if (challenge?.status !== 'active' || !singularity || !deps.campaignFinished(state) ||
        stats.transitionTimes.length !== eraIds.length) return;
    sampleChallenge(state, ctx);
    if (challenge.status !== 'active') return;
    const id = challenge.id;
    const score = ({
      'compute-cup': stats.recordUsefulFlops,
      'fixed-budget': singularity.validatedWork * singularity.stability,
      'low-power': stats.peakPowerW,
      'no-overclock': singularity.stability,
      'speedrun-generation': stats.elapsedActiveMs / 1000,
    })[id];
    if (id === 'compute-cup' && score <= 0) return;
    if (id === 'speedrun-generation' && score <= 0) return;
    const previous = profile.localBest[id]?.score;
    const isRecord = betterResult(id, score, previous);
    challenge.status = 'completed';
    if (!profile.completedChallenges.includes(id)) profile.completedChallenges.push(id);
    if (isRecord) profile.localBest[id] = { score, seed: state.seed, completedTick: state.tick };
    ctx.emit('challenge/completed', {
      id, score, isRecord, valid: true, avgUsefulFlops: stats.recordUsefulFlops,
      recordUsefulFlops: id === 'compute-cup' ? previous ?? 0 : 0,
      elapsedActiveSec: stats.elapsedActiveMs / 1000, targetSec: tuning.speedrunTargetSec,
      peakPower: stats.peakPowerW, powerCap: powerCap(state),
    });
  }

  function finishProject(state: GameState, ctx: SimContext, late: boolean, provenance: 'observed' | 'legacy'): void {
    if (!canOfferSingularity(state)) return;
    const { run } = ensure(state);
    const { stability, facilityPowerW } = deps.readTelemetry(state);
    run.stageCount = stageIds.length;
    run.singularity = {
      taskId: capstone.id, stageIds: [...stageIds], validatedWork,
      stability: provenance === 'observed' && nonnegative(stability) ? Math.min(1, stability) : 0,
      facilityPowerW: provenance === 'observed' && nonnegative(facilityPowerW) ? facilityPowerW : 0,
      onTime: !late, completedTick: state.tick, seed: state.seed, provenance,
    };
    ctx.emit('meta/singularity-completed', structuredClone(run.singularity));
    ctx.emit('meta/boundary-unlocked', { feature: META_FEATURES.reset });
    finishChallenge(state, ctx);
  }

  function observeEvent(state: GameState, ctx: SimContext, kind: string, value?: unknown): void {
    const { run } = ensure(state);
    if (run.resetConfirmed) return;
    const data = value as Record<string, unknown> | undefined;
    if (data?.taskId === capstone.id && canOfferSingularity(state)) {
      if (kind === 'task/accepted' || kind === 'task/abandoned') run.stageCount = 0;
      if (kind === 'task/stage-completed' && data.stageId === stageIds[run.stageCount] && run.stageCount < stageIds.length - 1) {
        run.stageCount += 1;
        ctx.emit('meta/singularity-stage', { taskId: capstone.id, stageId: data.stageId, stageCount: run.stageCount });
      }
      if (kind === 'task/completed') finishProject(state, ctx, data.late !== false, 'observed');
    }
    if (!state.flags.dev && !state.flags.devEverUsed && (!run.challenge || run.challenge.status === 'active') &&
        kind === 'bench/passed' && nonnegative(data?.avgUsefulFlops)) {
      run.stats.recordUsefulFlops = Math.max(run.stats.recordUsefulFlops, data.avgUsefulFlops);
    }
    if (run.challenge?.status !== 'active') return;
    if (kind === 'dev/enabled') failChallenge(state, ctx, 'dev');
    if (kind === 'econ/bankruptcy' || kind === 'econ/game-over') failChallenge(state, ctx, 'game-over');
    if (kind === 'campaign/transition') {
      const { transitionTimes, elapsedActiveMs } = run.stats;
      const eraId = eraIds[transitionTimes.length];
      if (eraId !== undefined && data?.fromEraId === eraId &&
          data.toEraId === (eraIds[transitionTimes.length + 1] ?? null)) {
        transitionTimes.push({ eraId, elapsedActiveMs });
      }
    }
    if (kind === 'campaign/finished') finishChallenge(state, ctx);
  }

  function track(state: GameState, ctx: SimContext): SimContext {
    return { ...ctx, emit(kind, data) {
      ctx.emit(kind, data);
      observeEvent(state, ctx, kind, data);
    } };
  }

  function guardCommand(state: GameState, cmd: Command, impact?: CommandImpact, projected = state) {
    if (readMeta(state)?.run.resetConfirmed && cmd.type !== 'meta/buyUpgrade') return reject(META_ERRORS.confirmed);
    if ('taskId' in cmd && cmd.taskId === capstone.id && cmd.type === 'task/accept' && !canOfferSingularity(state)) {
      return reject(META_ERRORS.locked);
    }
    if (cmd.type === 'campaign/advance' && inProjectEra(state) && !canReset(state)) return reject(META_ERRORS.locked);
    return guardChallengeCommand(state, cmd, powerCap(projected), impact);
  }

  const commands: CommandHandlers = {
    'meta/buyUpgrade': (state, cmd, ctx) => {
      const def = typeof cmd.id === 'string' ? upgradeById.get(cmd.id) : undefined;
      if (!def) return reject(META_ERRORS.unknownUpgrade);
      const { profile, run } = ensure(state);
      const level = Object.hasOwn(profile.ownedUpgrades, def.id) ? profile.ownedUpgrades[def.id]! : 0;
      if (level >= (def.repeatable ? tuning.endless.maxLevel : 1)) return reject(META_ERRORS.maxUpgrade);
      if (missingPrerequisite(def, profile, upgrades)) return reject(META_ERRORS.prerequisites);
      const cost = def.costInsights;
      const pending = run.resetConfirmed ? computeInsights(state) : undefined;
      if (cost > profile.insights + (pending?.award ?? 0)) return reject(META_ERRORS.insufficientInsights);
      if (pending?.category && pending.award > 0) {
        profile.insights += pending.award;
        profile.paidBest[pending.category] = pending.score;
      }
      profile.insights -= cost;
      profile.ownedUpgrades[def.id] = level + 1;
      ctx.emit('meta/upgrade-bought', { id: def.id, level: level + 1, cost });
      return { ok: true };
    },
    'meta/confirmReset': (state, _cmd, ctx) => {
      if (!canReset(state)) return reject(META_ERRORS.locked);
      const { run } = ensure(state);
      if (run.resetConfirmed) return reject(META_ERRORS.confirmed);
      run.resetConfirmed = true;
      state.paused = true;
      ctx.emit('meta/reset-confirmed', computeInsights(state));
      return { ok: true };
    },
  };

  return {
    id: 'meta',
    commands,
    canOfferSingularity,
    hasMetaFeature,
    guardCommand,
    observeEvent,
    observe(system: SimSystem): SimSystem {
      return {
        ...system,
        step(state, ctx, dt) { system.step(state, track(state, ctx), dt); },
        commands: Object.fromEntries(Object.entries(system.commands ?? {}).map(([type, handle]) => [
          type, ((state, cmd, ctx) => {
            if (ctx.projecting) return handle(state, cmd, ctx);
            const previous = type === 'econ/restartChapter' ? readMeta(state) : undefined;
            const result = handle(state, cmd, track(state, ctx));
            if (previous && result.ok) {
              const restored = ensure(state);
              restored.run.startingUpgrades = previous.run.startingUpgrades;
              if (previous.run.challenge) {
                restored.run.challenge = previous.run.challenge;
                restored.run.stats = previous.run.stats;
              }
              Object.assign(state.systems.meta as object, { profile: previous.profile });
            }
            return result;
          }) as typeof handle,
        ])),
      };
    },
    step(state: GameState, ctx: SimContext) {
      const { run } = ensure(state);
      if (run.resetConfirmed) return;
      if (!run.singularity && deps.capstonePreviouslyCompleted?.(state)) finishProject(state, ctx, true, 'legacy');
      sampleChallenge(state, ctx);
      finishChallenge(state, ctx);
    },
    validateSave(state: GameState) {
      const meta = readMeta(state);
      if (!meta) return;
      const { profile, run } = meta;
      knownIds([...Object.keys(profile.ownedUpgrades), ...Object.keys(run.startingUpgrades)], upgradeById, 'meta.upgrades');
      knownIds([...profile.completedChallenges, ...(run.challenge ? [run.challenge.id] : [])], challenges, 'meta.challenges');
    },
  } satisfies SimSystem & Record<string, unknown>;
}
