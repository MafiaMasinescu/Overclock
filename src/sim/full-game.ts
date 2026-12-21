import { generationGoalsFor } from '../content/ch0/goals';
import type { Content, ModuleDef, ModuleStatName, ModuleStats } from '../content/schema';
import type { CommandHandler, CommandHandlers } from './commands';
import { createGame } from './engine';
import type { Engine } from './engine';
import type { GameState } from './state';
import type { SimSystem } from './systems';
import { createAchievementSystem, initAchievements } from './systems/achievements';
import type { AchievementMeta } from './systems/achievements';
import { createAutomationSystem } from './systems/automation';
import { createBenchmarkSystem } from './systems/benchmark';
import { createCampaignSystem, playerEraId, syncCampaignToEra } from './systems/campaign';
import type { CampaignContent } from './systems/campaign';
import { readCampaignState } from './systems/campaign/state';
import { createDevSystem, withDevSupport } from './systems/dev';
import {
  createEconomySystem, economyResearchFactor, economyStopped, ECONOMY_TUNING, initEconomy, isRecovery,
  readEconomyState, recoveryCompleted,
} from './systems/economy';
import type { EconomyDifficulty } from './systems/economy';
import { createHardwareSystem, markHardwareDirty } from './systems/hardware';
import { HW_TUNING } from './systems/hardware/tuning';
import { createNetworkSystem } from './systems/network';
import { plugboardSystem, puzzles } from './systems/plugboard';
import type { PlugboardState } from './systems/plugboard';
import { getPrologue, prologueSystem } from './systems/prologue';
import { collectModifiers, createResearchSystem, readResearchState } from './systems/research';
import type { CollectedModifiers } from './systems/research';
import { ensureResearchState } from './systems/research/state';
import { createTaskSystem } from './systems/tasks';

export interface FullGameOptions {
  /** Run the plugboard tutorial after the machine arrives. Defaults to true. */
  readonly plugboard?: boolean;
  readonly difficulty?: EconomyDifficulty;
  /** Carry permanent unlocks into a fresh run, including after Boundary Reset. */
  readonly achievementMeta?: AchievementMeta;
  /** Integration tests can exercise real triggers using dev commands. */
  readonly testAchievementsInDev?: boolean;
}

type FullGameContent = CampaignContent & Pick<Content, 'achievements'>;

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

  const network = createNetworkSystem(modules);
  const goals = generationGoalsFor(content);
  const campaign = createCampaignSystem({ ...content, goals }, (state, ctx) => network.step(state, ctx, 0));
  const economy = createEconomySystem(content, { difficulty: opts.difficulty });
  // Physics reads these only while compiling the layout inside hardware.step.
  let physicsState: GameState;
  let modifiers: CollectedModifiers | undefined;
  const eraIndex = new Map(content.eras.map((era, i) => [era.id, i]));
  const hardware = createHardwareSystem(modules, {
    connectivity: network.connectivity,
    getStats(def, uid) {
      const stats = { ...effectiveStats(def, modifiers ??= collectModifiers(physicsState, researchDefs)) };
      const compatibility = campaign.compatibility(physicsState, def);
      if (compatibility === 'compatible' || readCampaignState(physicsState)?.retrofitted.includes(uid)) return stats;
      const factor = compatibility === 'obsolete' ? HW_TUNING.obsoleteFactor : HW_TUNING.unadaptedFactor;
      for (const stat of ['compute', 'powerSupply', 'cooling', 'bandwidth'] as const) {
        if (stats[stat] !== undefined) stats[stat] *= factor;
      }
      if (stats.memory !== undefined) {
        if (compatibility === 'obsolete') stats.memory *= factor;
        else if (stats.powerDraw !== undefined) stats.powerDraw /= factor;
      }
      return stats;
    },
    isAvailable: (state, def) => {
      const current = eraIndex.get(playerEraId(state));
      const introduced = eraIndex.get(def.era);
      return current !== undefined && introduced !== undefined && current >= introduced &&
        (def.unlockedBy === null || collectModifiers(state, researchDefs).unlockedModules.includes(def.id));
    },
  });
  const hardwareCommands = { ...hardware.commands };
  for (const type of ['hw/place', 'hw/remove', 'hw/rotate']) {
    const handle = hardwareCommands[type]!;
    hardwareCommands[type] = (state, cmd, ctx) => {
      const result = handle(state, cmd, ctx);
      if (result.ok) network.step(state, ctx, 0); // reconcile and refresh connectivity before the next tick
      return result;
    };
  }

  const tasks = createTaskSystem(content.tasks ?? [], {
    canDraw: (state, def) => !isRecovery(def) && !economy.restrictRegularOffers(state),
    deadlineFactor: (state) => readEconomyState(state)?.difficulty === 'relaxed' ? ECONOMY_TUNING.relaxedDeadlineFactor : 1,
    onCompleted: recoveryCompleted,
  });
  const research = createResearchSystem(researchDefs);
  const respec = research.commands!['research/respec']!;
  const benchmark = createBenchmarkSystem([...(content.benchmarks ?? []), ...goals.flatMap((goal) => goal.benchmarks ?? [])]);
  const advance = campaign.commands!['campaign/advance']!;
  campaign.commands!['campaign/advance'] = (state, cmd, ctx) => {
    const result = advance(state, cmd, ctx);
    if (result.ok) {
      tasks.refreshOffers(state, ctx);
      economy.step(state, ctx, 0);
    }
    return result;
  };
  const dev = createDevSystem(content);
  const achievements = createAchievementSystem(content, opts.testAchievementsInDev);
  const jump = dev.commands!['dev/jumpToEra']!;
  dev.commands!['dev/jumpToEra'] = (state, cmd, ctx) => {
    const result = jump(state, cmd, ctx);
    if (result.ok) {
      syncCampaignToEra(state);
      if (inChapter(state)) economy.step(state, ctx, 0);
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

  const systems = [
    gated(network, inChapter),
    gated({
      ...hardware,
      after: [network.id],
      commands: hardwareCommands,
      step(state, ctx, dt) {
        physicsState = state;
        modifiers = undefined;
        hardware.step(state, ctx, dt);
      },
    }, inChapter),
    gated({ ...tasks, after: [hardware.id] }, inChapter),
    gated({
      ...research,
      after: [tasks.id],
      commands: {
        ...research.commands,
        'research/respec': (state, cmd, ctx) => {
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
    gated({ ...economy, after: [campaign.id] }, (state) => !offCalendar(state)),
    dev,
  ).map(achievements.observe);
  // Automation uses applyCommand with the same wrapped handlers as Engine.dispatch.
  const handlers: CommandHandlers = Object.assign(Object.create(null), ...systems.map((system) => system.commands));
  const automation = createAutomationSystem(handlers);
  return systems.concat(gated({ ...automation, after: [economy.id] }, inChapter), achievements);
}

export function createFullGame(seed: number, content: FullGameContent, opts?: FullGameOptions): Engine {
  const game = createGame(seed, content, createFullGameSystems(content, opts));
  game.getState().flags.skipPlugboard = opts?.plugboard === false;
  initEconomy(game.getState(), opts?.difficulty);
  if (content.achievements?.length || opts?.achievementMeta) initAchievements(game.getState(), opts?.achievementMeta);
  return game;
}
