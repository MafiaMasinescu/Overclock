import { CONTENT } from '../content';
import { generationGoalsFor } from '../content/ch0/goals';
import { CH7_MODULES } from '../content/ch7/modules';
import type { Content, ModuleDef, ModuleStatName, ModuleStats, TaskDef } from '../content/schema';
import type { CommandHandler } from './commands';
import { createGame } from './engine';
import type { Engine } from './engine';
import type { GameState } from './state';
import type { SimSystem } from './systems';
import { createAchievementSystem, initAchievements } from './systems/achievements';
import type { AchievementMeta } from './systems/achievements';
import { AUTOMATION_FEATURES, createAutomationSystem } from './systems/automation';
import { createBenchmarkSystem, ensureBenchmarkState, type BenchmarkState } from './systems/benchmark';
import { ch2HardwareStats, createCh2Mechanics, createCh2Workloads, selectedIsa, selectDevResearch } from './systems/ch2-mechanics';
import { createCampaignSystem, playerEraId, syncCampaignToEra } from './systems/campaign';
import type { CampaignContent } from './systems/campaign';
import { readCampaignState } from './systems/campaign/state';
import { ensureCh2State, readCh2State } from './systems/ch2-mechanics/state';
import { createDevSystem, readDevState, withDevSupport } from './systems/dev';
import {
  createEconomySystem, economyResearchFactor, economyStopped, ECONOMY_TUNING, initEconomy, isRecovery,
  readEconomyState, recoveryCompleted,
} from './systems/economy';
import type { EconomyDifficulty } from './systems/economy';
import { createHardwareSystem, ensureHardwareState, markHardwareDirty, resolveProfile, type HardwareState } from './systems/hardware';
import { HW_TUNING } from './systems/hardware/tuning';
import {
  buildNextRun, canPostCashFlow, challengeStartOptions, collectMetaEffects, createMetaSystem, initMeta,
  META_FEATURES, powerCommands, readMeta, readRunMetaEffects, recordActiveTime, recordCashFlow, updatePredictiveTelemetry,
  type MetaStartOptions,
} from './systems/meta';
import { createNetworkSystem } from './systems/network';
import { plugboardSystem, puzzles } from './systems/plugboard';
import type { PlugboardState } from './systems/plugboard';
import { getPrologue, prologueSystem } from './systems/prologue';
import { createQuantumSystem, readQuantumState } from './systems/quantum';
import { collectModifiers, createResearchSystem, readResearchState } from './systems/research';
import type { CollectedModifiers } from './systems/research';
import { ensureResearchState } from './systems/research/state';
import { createTaskSystem, readTaskState, TASK_TUNING } from './systems/tasks';
import { ensureTasksState } from './systems/tasks/state';

export interface FullGameOptions extends MetaStartOptions {
  /** Run the plugboard tutorial after the machine arrives. Defaults to true. */
  readonly plugboard?: boolean;
  readonly difficulty?: EconomyDifficulty;
  /** Carry permanent unlocks into a fresh run, including after Boundary Reset. */
  readonly achievementMeta?: AchievementMeta;
  /** Integration tests can exercise real triggers using dev commands. */
  readonly testAchievementsInDev?: boolean;
}

type FullGameContent = CampaignContent & Pick<Content, 'achievements' | 'challenges' | 'metaUpgrades'>;
const hardwareOf = (state: GameState) => state.systems.hardware as HardwareState | undefined;

function gated(system: SimSystem, enabled: (state: GameState) => boolean): SimSystem {
  const commands: Record<string, CommandHandler> = {};
  for (const [type, handle] of Object.entries(system.commands ?? {})) {
    commands[type] = (state, cmd, ctx) => enabled(state) ? handle(state, cmd, ctx) : { ok: false, error: 'system is inactive' };
  }
  return {
    ...system,
    commands,
    afterUpdate: system.afterUpdate && ((state) => {
      if (enabled(state)) system.afterUpdate!(state);
    }),
    step(state, ctx, dt) {
      if (enabled(state)) system.step(state, ctx, dt);
    },
  };
}

function effectiveStats(def: ModuleDef, modifiers: CollectedModifiers): ModuleStats {
  const targets = ['*', ...def.tags.map((tag) => `tag:${tag}`), def.id];
  const stats = { ...def.stats };
  for (const stat of Object.keys(stats) as ModuleStatName[]) {
    let value = stats[stat]!;
    for (const target of targets) value *= modifiers.statMultipliers[target]?.[stat] ?? 1;
    stats[stat] = value;
  }
  return stats;
}

/** Rebuild the same registry when loading a full-game save through persistence. */
export function createFullGameSystems(content: FullGameContent, opts: FullGameOptions = {}): SimSystem[] {
  const modules = content.modules ?? [];
  const researchDefs = content.research ?? [];
  const room = (state: GameState) => (getPrologue(state)?.phase ?? 'room') === 'room';
  const board = (state: GameState) => !(state.flags.skipPlugboard ??
    (opts.plugboard === false || readCampaignState(state) !== undefined)) && getPrologue(state)?.phase === 'machine' &&
    ((state.systems.plugboard as PlugboardState | undefined)?.solved.length ?? 0) < puzzles.length;
  const offCalendar = (state: GameState) => room(state) || board(state);
  const inChapter = (state: GameState) => !offCalendar(state) && !economyStopped(state);
  const eraIndex = new Map(content.eras.map((era, i) => [era.id, i]));
  const eraOf = (state: GameState) => eraIndex.get(playerEraId(state)) ?? -1;
  const inQuantumEra = (state: GameState) => (content.eras[eraOf(state)]?.chapter ?? 0) >= 7;
  const catalog = new Map(modules.map((def) => [def.id, def]));
  const quantumModules = CH7_MODULES.flatMap((original) => {
    const def = catalog.get(original.id);
    return def ? [{ ...original, ...def, ports: { ...original.ports, ...def.ports } }] : [];
  });
  const quantumIds = new Set<string>(quantumModules.map((def) => def.id));
  const capstone = content.tasks?.find((def) => def.tags.includes('LANDauer') && def.eraRange.from === 'epilog');
  const cachedModifiers = new WeakMap<readonly string[], { length: number; modifiers: CollectedModifiers }>();
  function modifiersOf(state: GameState): CollectedModifiers {
    const completed = readResearchState(state).completed;
    const cached = cachedModifiers.get(completed);
    if (cached?.length === completed.length) return cached.modifiers;
    const modifiers = collectModifiers(state, researchDefs);
    cachedModifiers.set(completed, { length: completed.length, modifiers });
    return modifiers;
  }
  const rawFeature = (state: GameState, name: string) => modifiersOf(state).features.includes(name);
  function earlyFeature(state: GameState, name: string, lead: number): boolean {
    const era = eraOf(state);
    return lead > 0 && era >= 0 && researchDefs.some((def) => {
      const unlock = eraIndex.get(def.era);
      return unlock !== undefined && era >= unlock - lead &&
        def.effects.some((effect) => effect.type === 'unlockFeature' && effect.feature === name);
    });
  }

  const network = createNetworkSystem(modules);
  const ch2 = createCh2Mechanics(researchDefs, modules, (state) =>
    earlyFeature(state, 'blueprint-library', readRunMetaEffects(state).blueprintGenerationsEarlier));
  const ch2Workloads = createCh2Workloads(content.tasks ?? [], network.connectivity, ch2.hasFeature);
  const meta = capstone && capstone.eraRange.to === content.eras.at(-1)?.id && content.metaUpgrades && content.challenges
    ? createMetaSystem({
      upgrades: content.metaUpgrades,
      challenges: content.challenges,
      capstone,
      eraIds: content.eras.map(({ id }) => id),
      readEra: playerEraId,
      hasFeature: rawFeature,
      campaignFinished: (state) => readCampaignState(state)?.finished === true,
      capstonePreviouslyCompleted: (state) => readTaskState(state)?.completed.includes(capstone.id) === true,
      readTelemetry(state) {
        const hw = hardwareOf(state);
        const q = readQuantumState(state);
        return {
          facilityPowerW: (hw?.metrics.powerDemandW ?? 0) + (q?.metrics.powerDemandW ?? 0),
          stability: hw?.offline || !hw ? 0 : hw.metrics.factors.stability,
          overclocked: hw?.profile === 'boost' || hw?.profile === 'manual',
        };
      },
    }) : undefined;
  const goals = generationGoalsFor(content);
  const campaign = createCampaignSystem({ ...content, goals }, (state, ctx) => network.step(state, ctx, 0), {
    canFinish: (state) => meta?.hasMetaFeature(state, META_FEATURES.reset) ?? true,
    salvageFactor: (state) => readRunMetaEffects(state).salvageFactor,
    retrofitCostFactor: (state) => readRunMetaEffects(state).retrofitCostFactor,
  });
  const economy = createEconomySystem(content, {
    difficulty: opts.difficulty,
    unlockRecoveryGrants: (state) => readRunMetaEffects(state).unlockRecoveryGrants,
  });
  // Physics reads these only while compiling the layout inside hardware.step.
  let physicsState: GameState;
  function classicalStats(state: GameState, def: ModuleDef, uid: number, mods: CollectedModifiers): ModuleStats {
    const stats = ch2HardwareStats(state, def, effectiveStats(def, mods));
    const compatibility = campaign.compatibility(state, def);
    if (compatibility === 'compatible' || readCampaignState(state)?.retrofitted.includes(uid)) return stats;
    const factor = compatibility === 'obsolete' ? HW_TUNING.obsoleteFactor : HW_TUNING.unadaptedFactor;
    for (const stat of ['compute', 'powerSupply', 'cooling', 'bandwidth'] as const) {
      if (stats[stat] !== undefined) stats[stat] *= factor;
    }
    if (stats.memory !== undefined) {
      if (compatibility === 'obsolete') stats.memory *= factor;
      else if (stats.powerDraw !== undefined) stats.powerDraw /= factor;
    }
    return stats;
  }
  function available(state: GameState, def: ModuleDef): boolean {
    const introduced = eraIndex.get(def.era);
    return introduced !== undefined && eraOf(state) >= introduced &&
      (def.chapter !== 2 || !def.tags.includes('exclusive-isa') || def.unlockedBy === selectedIsa(state)) &&
      (def.unlockedBy === null || modifiersOf(state).unlockedModules.includes(def.id));
  }
  const quantum = createQuantumSystem({
    modules: quantumModules,
    canPlaceModule: (state, def) => inQuantumEra(state) &&
      (available(state, def) || readDevState(state)?.unlockedModules.includes(def.id) === true),
    features(state) {
      if (!inQuantumEra(state)) return [];
      const features = modifiersOf(state).features;
      return readRunMetaEffects(state).preserveHybridScheduler ? [...features, 'unified-hybrid-scheduler'] : features;
    },
    getStats: (state, def) => effectiveStats(def, modifiersOf(state)),
    host(state) {
      const metrics = hardwareOf(state)?.metrics;
      return {
        usefulFlops: metrics?.usefulFlops ?? 0,
        powerHeadroomW: metrics && !metrics.offline ? Math.max(0, metrics.powerSupplyW - metrics.powerDemandW) : 0,
        temperatureK: Math.max(0, (metrics?.maxTempC ?? HW_TUNING.ambientC) + 273.15),
      };
    },
  });
  const hardware = createHardwareSystem(modules, {
    connectivity: network.connectivity,
    observePerformance: ch2Workloads.observePerformance,
    getStats: (def, uid) => classicalStats(physicsState, def, uid, modifiersOf(physicsState)),
    isAvailable: available,
  });
  const hardwareCommands = { ...hardware.commands };
  for (const type of ['hw/place', 'hw/remove', 'hw/rotate']) {
    const handle = hardwareCommands[type]!;
    hardwareCommands[type] = (state, cmd, ctx) => {
      if (type === 'hw/place' && quantumIds.has(cmd.defId)) {
        return quantum.commands!['quantum/place']!(state, cmd, ctx);
      }
      const result = handle(state, cmd, ctx);
      if (result.ok) network.step(state, ctx, 0); // reconcile and refresh connectivity before the next tick
      return result;
    };
  }

  const canAccept = (state: GameState, def: TaskDef) =>
    quantum.canOfferTask(state, def) && (def.id !== capstone?.id || !meta || meta.canOfferSingularity(state));
  const tasks = createTaskSystem(content.tasks ?? [], {
    canDraw: (state, def) => canAccept(state, def) && !isRecovery(def) && !economy.restrictRegularOffers(state),
    canAccept,
    deadlineFactor: (state) => readEconomyState(state)?.difficulty === 'relaxed' ? ECONOMY_TUNING.relaxedDeadlineFactor : 1,
    onCompleted: recoveryCompleted,
    adjustComputeShare: ch2Workloads.adjustComputeShare,
    advanceTask: quantum.advanceTask,
  });
  const research = createResearchSystem(researchDefs, (state) => readRunMetaEffects(state).documentedExperimentRetryBonus);
  const respec = research.commands!['research/respec']!;
  const benchmark = createBenchmarkSystem(
    [...(content.benchmarks ?? []), ...goals.flatMap((goal) => goal.benchmarks ?? [])], ch2Workloads.benchmarks,
  );
  const advance = campaign.commands!['campaign/advance']!;
  campaign.commands!['campaign/advance'] = (state, cmd, ctx) => {
    const result = advance(state, cmd, ctx);
    if (result.ok) {
      tasks.refreshOffers(state, ctx);
      economy.step(state, ctx, 0);
    }
    return result;
  };
  const dev = createDevSystem(content, (state, defs, replacing) =>
    selectDevResearch(state, defs, replacing).filter((def) => quantum.isTechnologyResearchAllowed(state, def.id)));
  const achievements = createAchievementSystem(content, opts.testAchievementsInDev);
  const jump = dev.commands!['dev/jumpToEra']!;
  dev.commands!['dev/jumpToEra'] = (state, cmd, ctx) => {
    const result = jump(state, cmd, ctx);
    if (result.ok) {
      syncCampaignToEra(state);
      if (!inQuantumEra(state)) delete state.systems.quantum;
      if (inChapter(state)) {
        if (inQuantumEra(state)) quantum.step(state, ctx, 0);
        economy.step(state, ctx, 0);
      }
    }
    return result;
  };
  const completeTask = dev.commands!['dev/completeTask']!;
  dev.commands!['dev/completeTask'] = (state, cmd, ctx) => {
    const result = completeTask(state, cmd, ctx);
    const def = content.tasks?.find(({ id }) => id === cmd.id);
    if (result.ok && def) recoveryCompleted(state, ctx, def);
    return result;
  };
  function projectedDemand(state: GameState): number {
    const hw = hardwareOf(state);
    if (!hw) return quantum.powerDemand(state);
    const { freq, volt } = resolveProfile(hw.profile, hw.manual);
    const mods = modifiersOf(state);
    let watts = quantum.powerDemand(state);
    for (const { defId, uid } of hw.modules) {
      const def = catalog.get(defId)!;
      const stats = classicalStats(state, def, uid, mods);
      watts += (stats.powerDraw ?? 0) * HW_TUNING.powerUnitW * ((stats.compute ?? 0) > 0 ? freq * volt * volt : 1);
    }
    return watts;
  }

  const systems = [
    gated(network, inChapter),
    gated({
      ...hardware,
      after: [network.id],
      commands: hardwareCommands,
      step(state, ctx, dt) {
        physicsState = state;
        const suite = ch2Workloads.suiteInputs(state);
        const hw = ensureHardwareState(state);
        const before = hw.inputs;
        const previousTemp = hw.metrics.maxTempC;
        const previousStability = hw.metrics.factors.stability;
        if (suite) hw.inputs = { ...suite, memoryDemand: Math.max(suite.memoryDemand, before.memoryDemand) };
        try {
          hardware.step(state, ctx, dt);
        } finally {
          hw.inputs = before;
        }
        hw.metrics.usefulFlops *= readRunMetaEffects(state).sustainedComputeFactor;
        updatePredictiveTelemetry(state, ctx, previousTemp, previousStability, hw.metrics, dt);
      },
    }, inChapter),
    gated({ ...quantum, after: [hardware.id] }, (state) => inChapter(state) && inQuantumEra(state)),
    gated({ ...tasks, after: [quantum.id] }, inChapter),
    gated({
      ...research,
      after: [tasks.id],
      commands: {
        ...research.commands,
        'research/start': (state, cmd, ctx) =>
          quantum.isTechnologyResearchAllowed(state, cmd.id) ? research.commands!['research/start']!(state, cmd, ctx)
            : { ok: false, error: 'quantum.error.technology' },
        'research/respec': (state, cmd, ctx) => {
          if (ch2.fundingResearchInUse(state, cmd.id)) return { ok: false, error: 'ch2.mechanics.error.fundingChosen' };
          const result = respec(state, cmd, ctx);
          if (result.ok) markHardwareDirty(state);
          return result;
        },
      },
      step(state, ctx, dt) {
        const rs = ensureResearchState(state);
        const before = rs.completed.length;
        const baseFactor = rs.computeFactor;
        rs.computeFactor *= economyResearchFactor(state);
        try {
          research.step(state, ctx, dt);
        } finally {
          rs.computeFactor = baseFactor;
        }
        if (rs.completed.length !== before) markHardwareDirty(state);
      },
    }, inChapter),
    gated({ ...benchmark, after: [research.id] }, inChapter),
    gated({ ...prologueSystem, after: [benchmark.id], offCalendar }, room),
    gated({ ...plugboardSystem, after: [prologueSystem.id] }, board),
  ].map(withDevSupport(content, network)).concat(
    gated({ ...campaign, after: [benchmark.id] }, inChapter),
    gated({ ...ch2, after: [campaign.id] }, inChapter),
    gated({ ...economy, after: [ch2.id] }, (state) => !offCalendar(state)),
    dev,
  );
  const automation = createAutomationSystem(undefined, (state, features) => {
    if (earlyFeature(state, AUTOMATION_FEATURES.rules, readRunMetaEffects(state).automationGenerationsEarlier)) {
      features.add(AUTOMATION_FEATURES.rules);
    }
  });
  systems.push(gated({ ...automation, after: [economy.id] }, inChapter));
  const observed = systems.map((system) => achievements.observe(meta?.observe(system) ?? system));
  if (meta) observed.push(achievements.observe({
    ...meta,
    after: [automation.id, dev.id],
    observeCoreEvent: meta.observeEvent,
    onAdvance: recordActiveTime,
    recordCashFlow,
    canPostCashFlow,
    checkCommand(state, cmd, project) {
      const challenge = readMeta(state)?.run.challenge;
      const checkPower = challenge?.id === 'low-power' && powerCommands.has(cmd.type);
      const allowed = meta.guardCommand(state, cmd, checkPower ? { powerW: 0 } : undefined);
      if (!allowed.ok || challenge?.status !== 'active' || (!checkPower && challenge.id !== 'fixed-budget')) return allowed;
      const { state: proposed, result, flow } = project();
      if (!result.ok) return result;
      if (!checkPower) return meta.guardCommand(state, cmd, flow);
      let powerW = projectedDemand(proposed);
      for (const { id } of readResearchState(proposed).active) {
        ensureResearchState(proposed).completed.push(id);
        powerW = Math.max(powerW, projectedDemand(proposed));
      }
      return meta.guardCommand(state, cmd, { ...flow, powerW });
    },
  }));
  return observed.concat(achievements);
}

export function createFullGame(seed: number, content: FullGameContent, opts: FullGameOptions = {}): Engine {
  const start = { ...opts, ...challengeStartOptions(seed, opts.challengeId) };
  const game = createGame(start.seed, content, createFullGameSystems(content, start));
  const state = game.getState();
  state.flags.skipPlugboard = start.plugboard === false;
  initEconomy(state, start.difficulty);
  initMeta(state, start);
  if (content.achievements?.length || start.achievementMeta) initAchievements(state, start.achievementMeta);
  const effects = readRunMetaEffects(state);
  state.resources.cash += effects.startingCash;
  state.resources.researchData += effects.startingResearchData;
  if (effects.startingDiagnosticData) ensureResearchState(state).diagnosticReserve = effects.startingDiagnosticData;
  if (effects.extraTaskSlots) ensureTasksState(state, TASK_TUNING).slots += effects.extraTaskSlots;
  return game;
}

export interface NextRunOptions extends Omit<FullGameOptions, 'metaProfile' | 'achievementMeta'> {
  seed?: number;
  content?: FullGameContent;
}

/** Starts from the confirmed reset. The old engine and its save can still be inspected. */
export function startNextRun(engineOrState: Engine | GameState, options: NextRunOptions = {}): Engine | undefined {
  const previous = 'getState' in engineOrState ? engineOrState.getState() : engineOrState;
  const next = buildNextRun(previous, options);
  if (!next) return undefined;
  const game = createFullGame(next.startOptions.seed, options.content ?? CONTENT, { ...options, ...next.startOptions });
  const state = game.getState();
  const effects = collectMetaEffects(next.profile);
  const blueprints = readCh2State(previous)?.blueprints;
  if (effects.preserveBlueprints && blueprints) ensureCh2State(state).blueprints = structuredClone(blueprints);
  const book = (previous.systems.benchmark as BenchmarkState | undefined)?.history;
  if (effects.preserveBenchmarkBook && book) ensureBenchmarkState(state).history = structuredClone(book);
  if (effects.preserveEncyclopedia && previous.systems.encyclopedia !== undefined) {
    state.systems.encyclopedia = structuredClone(previous.systems.encyclopedia);
  }
  return game;
}
