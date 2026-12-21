import { generationGoalsFor } from '../content/ch0/goals';
import type { ModuleDef, ModuleStatName, ModuleStats } from '../content/schema';
import type { CommandHandler } from './commands';
import { createGame } from './engine';
import type { Engine } from './engine';
import type { GameState } from './state';
import type { SimSystem } from './systems';
import { createBenchmarkSystem } from './systems/benchmark';
import { createCampaignSystem, playerEraId, syncCampaignToEra } from './systems/campaign';
import type { CampaignContent } from './systems/campaign';
import { createDevSystem, withDevSupport } from './systems/dev';
import { createHardwareSystem, markHardwareDirty } from './systems/hardware';
import { createNetworkSystem } from './systems/network';
import { plugboardSystem, puzzles } from './systems/plugboard';
import type { PlugboardState } from './systems/plugboard';
import { getPrologue, prologueSystem } from './systems/prologue';
import { collectModifiers, createResearchSystem, readResearchState } from './systems/research';
import type { CollectedModifiers } from './systems/research';
import { createTaskSystem } from './systems/tasks';

export interface FullGameOptions {
  /** Run the plugboard tutorial after the machine arrives. Defaults to true. */
  readonly plugboard?: boolean;
}

function gated(system: SimSystem, enabled: (state: GameState) => boolean): SimSystem {
  const commands: Record<string, CommandHandler> = {};
  for (const [type, handle] of Object.entries(system.commands ?? {})) {
    commands[type] = (state, cmd, ctx) => enabled(state) ? handle(state, cmd, ctx) : { ok: false, error: 'system is inactive' };
  }
  return {
    ...system,
    commands,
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
export function createFullGameSystems(content: CampaignContent, opts: FullGameOptions = {}): SimSystem[] {
  const modules = content.modules ?? [];
  const researchDefs = content.research ?? [];
  const room = (state: GameState) => (getPrologue(state)?.phase ?? 'room') === 'room';
  const usePlugboard = opts.plugboard !== false;
  const board = (state: GameState) => usePlugboard && getPrologue(state)?.phase === 'machine' &&
    ((state.systems.plugboard as PlugboardState | undefined)?.solved.length ?? 0) < puzzles.length;
  const offCalendar = (state: GameState) => room(state) || board(state);
  const inChapter = (state: GameState) => !offCalendar(state);

  const network = createNetworkSystem(modules);
  // Physics reads these only while compiling the layout inside hardware.step.
  let physicsState: GameState;
  let modifiers: CollectedModifiers | undefined;
  const eraIndex = new Map(content.eras.map((era, i) => [era.id, i]));
  const hardware = createHardwareSystem(modules, {
    connectivity: network.connectivity,
    getStats: (def) => effectiveStats(def, modifiers ??= collectModifiers(physicsState, researchDefs)),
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

  const tasks = createTaskSystem(content.tasks ?? []);
  const research = createResearchSystem(researchDefs);
  const respec = research.commands!['research/respec']!;
  const goals = generationGoalsFor(content);
  const benchmark = createBenchmarkSystem([...(content.benchmarks ?? []), ...goals.flatMap((goal) => goal.benchmarks ?? [])]);
  const campaign = createCampaignSystem({ ...content, goals }, (state, ctx) => network.step(state, ctx, 0));
  const dev = createDevSystem(content, offCalendar);
  const jump = dev.commands!['dev/jumpToEra']!;
  dev.commands!['dev/jumpToEra'] = (state, cmd, ctx) => {
    const result = jump(state, cmd, ctx);
    if (result.ok) syncCampaignToEra(state);
    return result;
  };

  return [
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
    gated({
      ...tasks,
      after: [hardware.id],
      step(state, ctx, dt) {
        // The offer board follows the player's generation even when history moves on.
        const calendar = state.calendar;
        const eraId = playerEraId(state);
        if (eraId !== calendar.eraId) state.calendar = { ...calendar, eraId };
        try {
          tasks.step(state, ctx, dt);
        } finally {
          state.calendar = calendar;
        }
      },
    }, inChapter),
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
        const before = readResearchState(state).completed.length;
        research.step(state, ctx, dt);
        if (readResearchState(state).completed.length !== before) markHardwareDirty(state);
      },
    }, inChapter),
    gated({ ...benchmark, after: [research.id] }, inChapter),
    gated({ ...prologueSystem, after: [benchmark.id], offCalendar }, room),
    gated({ ...plugboardSystem, after: [prologueSystem.id] }, board),
  ].map(withDevSupport(content, network)).concat(gated({ ...campaign, after: [benchmark.id] }, inChapter), dev);
}

export function createFullGame(seed: number, content: CampaignContent, opts?: FullGameOptions): Engine {
  return createGame(seed, content, createFullGameSystems(content, opts));
}
