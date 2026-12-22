// A simple scripted player for balance.test.ts. It starts a generation with the previous generation's hall,
// goal cash, reputation and research, then plays the real simulation with ordinary commands only and no events.
import { createFullGame } from '../sim';
import type { Command } from '../sim/commands';
import type { BenchmarkState } from '../sim/systems/benchmark';
import { readCampaignState } from '../sim/systems/campaign/state';
import { economyStopped, readEconomyState } from '../sim/systems/economy';
import type { HardwareState } from '../sim/systems/hardware';
import { salvageValue } from '../sim/systems/hardware/tuning';
import { getNetworkState } from '../sim/systems/network';
import { buildGraph, component } from '../sim/systems/network/connectivity';
import { buildGrid, resolveLayout } from '../sim/systems/network/grid';
import { addExits, shortestRoute } from '../sim/systems/network/routing';
import type { Exits } from '../sim/systems/network/routing';
import { readQuantumState } from '../sim/systems/quantum';
import { readResearchState } from '../sim/systems/research';
import { doneWork, estimateFinish, readTaskState, totalWork } from '../sim/systems/tasks';
import type { Content, ModuleDef, ResearchDef, TaskDef } from './schema';

export interface Layout { rows: string[]; quantum?: string[] }
export type Layouts = Record<string, Layout>;

interface Slot { defId: string; x: number; y: number }

const SIDES = ['n', 'e', 's', 'w'] as const;
const EXPANSION_PDU = 'ch3-datacenter-pdu';

const expand = (rows: string[]) => rows.map((row) => row.split(' ').flatMap((entry) => {
  const [id, count] = entry.split('*');
  return Array<string>(Number(count ?? 1)).fill(id!);
}));

export function createPlayer(content: Content, layouts: Layouts) {
  const mods = new Map<string, ModuleDef>(content.modules.map((def) => [def.id, def]));
  const research = new Map<string, ResearchDef>(content.research.map((def) => [def.id, def]));
  const tasks = new Map<string, TaskDef>(content.tasks.map((def) => [def.id, def]));
  const eraIds = content.eras.map(({ id }) => id);
  const goals = eraIds.map((id) => content.goals!.find((goal) => goal.eraId === id));
  const featureResearch = (feature: string) => content.research.find((def) =>
    def.effects.some((effect) => effect.type === 'unlockFeature' && effect.feature === feature))!.id;

  const overlaps = (a: Slot, b: Slot) => {
    const s = mods.get(a.defId)!.size;
    const t = mods.get(b.defId)!.size;
    return a.x < b.x + t.w && b.x < a.x + s.w && a.y < b.y + t.h && b.y < a.y + s.h;
  };

  /** Rows are bottom-aligned, left to right, skipping the unit a facility expansion places by itself. */
  function floorPlan(rows: string[]): { slots: Slot[]; bays: number } {
    const slots: Slot[] = [];
    const pdus: Slot[] = [];
    let y = 0;
    for (const row of expand(rows)) {
      const height = Math.max(...row.map((id) => mods.get(id)!.size.h));
      while (y + height > 10 * (pdus.length + 1)) pdus.push({ defId: EXPANSION_PDU, x: 0, y: 10 * (pdus.length + 1) });
      let x = 0;
      for (const defId of row) {
        const slot = { defId, x, y: y + height - mods.get(defId)!.size.h };
        while (pdus.some((pdu) => overlaps(pdu, slot))) slot.x++;
        if (slot.x + mods.get(defId)!.size.w > 16) throw new Error(`row too wide: ${row.join(' ')}`);
        slots.push(slot);
        x = slot.x + mods.get(defId)!.size.w;
      }
      y += height;
    }
    return { slots, bays: pdus.length };
  }

  /** Research (with prerequisites) not in `done`, prerequisites first. */
  function closure(ids: readonly string[], done: ReadonlySet<string>): string[] {
    const out = new Set<string>();
    const add = (id: string) => {
      if (done.has(id) || out.has(id)) return;
      research.get(id)!.prerequisites.forEach(add);
      out.add(id);
    };
    ids.forEach(add);
    return [...out];
  }

  const unlocksOf = (layout: Layout) => [...expand(layout.rows).flat(), ...layout.quantum ?? []]
    .flatMap((id) => mods.get(id)!.unlockedBy ?? []);
  const featuresOf = (layout: Layout) => [
    ...floorPlan(layout.rows).bays ? [featureResearch('facility-layout')] : [],
  ];

  /** What a player who reached generation `index` had to research on the way. */
  function arrivedWith(index: number): string[] {
    const ids = goals.slice(0, index).flatMap((goal) => [...goal?.research ?? [], ...goal?.anyResearch?.slice(0, 1) ?? []]);
    for (const layout of Object.values(layouts).slice(0, index)) ids.push(...unlocksOf(layout), ...featuresOf(layout));
    return closure(ids, new Set());
  }

  function setup(index: number) {
    const game = createFullGame(1, { ...content, events: [] }, { plugboard: false });
    const send = (cmd: Command) => {
      const result = game.dispatch(cmd);
      if (!result.ok) throw new Error(`${JSON.stringify(cmd)}: ${result.error}`);
    };
    const eraId = eraIds[index]!;
    if (index === 0) {
      send({ type: 'prologue/skip' });
      game.advance(100);
      return game;
    }
    send({ type: 'dev/enable' });
    send({ type: 'dev/jumpToEra', eraId });
    const state = game.getState();
    const done = arrivedWith(index);
    game.advance(100);
    (state.systems.research as { completed: string[] }).completed = done;
    // Evidence behind that research, and from the contracts earlier goals made the player finish.
    const forced = goals.slice(0, index).flatMap((goal, i) => (goal?.completedTaskTags ?? []).flatMap((tag) =>
      content.tasks.find((t) => t.tags.includes(tag) && t.eraRange.from === eraIds[i] && !t.military)?.id ?? []));
    const earned = forced.flatMap((id) => tasks.get(id)!.grantsEvidence ?? []);
    state.systems.evidence = { owned: [...new Set([...done.flatMap((id) => research.get(id)!.requiresEvidence ?? []), ...earned])] };

    // The contracts earlier goals made the player deliver stay delivered.
    state.systems.tasks = { ...state.systems.tasks as object, completed: forced };
    send({ type: 'dev/infiniteMoney', enabled: true });
    const previous = layouts[eraIds[index - 1]!]!;
    const { slots, bays } = floorPlan(previous.rows);
    for (let bay = 0; bay < bays; bay++) send({ type: 'ch3/expandFacility' });
    for (const slot of slots) send({ type: 'hw/place', ...slot });
    if (previous.quantum) {
      send({ type: 'quantum/chooseTechnology', technology: 'superconducting' });
      // Error correction needs logical qubits; without them a code distance stops all quantum work.
      if (previous.quantum.includes('ch7-logical-qpu')) game.dispatch({ type: 'quantum/setCodeDistance', distance: 3 });
      for (const defId of previous.quantum) if (!placeQuantum(game, defId)) throw new Error(`no room for ${defId}`);
    }
    game.dispatch({ type: 'ch6/choosePrimary', architecture: 'photonics' });
    cable(game);
    send({ type: 'dev/infiniteMoney', enabled: false });
    const passed = goals.slice(0, index);
    state.resources.cash = passed.reduce((cash, goal) => goal?.minCash ?? cash, 0);
    state.resources.reputation = passed.reduce((rep, goal) => goal?.minReputation ?? rep, 0);
    state.resources.researchData = 0;
    return game;
  }

  type Game = ReturnType<typeof createFullGame>;
  const hardwareOf = (game: Game) => game.getState().systems.hardware as HardwareState | undefined;

  /** First free spot; a QPU and its cryostat go as close to each other as they fit. */
  function placeQuantum(game: Game, defId: string) {
    const fridge = 'ch7-cryostat-dilution';
    const partner = readQuantumState(game.getState())?.grid.modules.find((m) =>
      defId === fridge ? m.defId.endsWith('qpu') : defId.endsWith('qpu') && m.defId === fridge);
    const distance = (s: { x: number; y: number }) => partner ? Math.hypot(s.x - partner.x, s.y - partner.y) : 0;
    return Array.from({ length: 96 }, (_, i) => ({ x: i % 12, y: Math.floor(i / 12) }))
      .sort((a, b) => distance(a) - distance(b))
      .some(({ x, y }) => game.dispatch({ type: 'quantum/place', defId, x, y }).ok);
  }

  /** One power net and one data net: repeatedly cable the nearest module that is not on it yet. */
  function cable(game: Game) {
    for (const net of ['power', 'data'] as const) {
      for (;;) {
        const hw = hardwareOf(game)!;
        const grid = buildGrid(hw, resolveLayout(hw, mods));
        const modules = [...grid.modules.values()];
        // Power has to come from a supply and data from a memory, whichever is within reach.
        const sources = modules.filter(({ stats }) => net === 'power' ? stats.powerSupply : stats.memory);
        if (!sources.length) break;
        const graph = buildGraph(grid, getNetworkState(game.getState())?.cables ?? [], net);
        const reached = new Set(sources.flatMap(({ uid }) => [...component(graph.links, uid)]));
        const from: Exits = new Map();
        const to: Exits = new Map();
        for (const { uid } of modules) {
          for (const side of SIDES) addExits(reached.has(uid) ? from : to, grid, net, { uid, side });
        }
        const route = shortestRoute(grid, net, from, to, graph.used);
        if (!route || !game.dispatch({ type: 'net/connect', ...route }).ok) break;
      }
    }
  }

  /** Plays one generation until the campaign advances with the new hall built, or `limitSec` passes. */
  function play(eraId: string, limitSec: number) {
    const index = eraIds.indexOf(eraId);
    const goal = goals[index];
    const layout = layouts[eraId]!;
    const game = setup(index);
    const state = game.getState();
    const { slots, bays } = floorPlan(layout.rows);
    const wantedUnlocks = [...unlocksOf(layout), ...featuresOf(layout)];
    const benchmarkDefs = goals.flatMap((g) => g?.benchmarks ?? []);
    const benchmarks = [...goal?.benchmarks ?? [], ...benchmarkDefs.filter((b) => goal?.certifications?.includes(b.id))];
    // The epilogue ends with its Landauer contract, which leaves the Singularity Data for the Boundary Reset.
    const capstone = eraId === 'epilog' ? content.tasks.find((def) => def.eraRange.from === eraId && def.tags.includes('LANDauer')) : undefined;
    if (capstone) wantedUnlocks.push(featureResearch('landauer-validation'), featureResearch('singularity-data-project'));

    const completedResearch = () => new Set(readResearchState(state).completed);
    const unlocked = (defId: string) => {
      const by = mods.get(defId)!.unlockedBy;
      return by === null || readResearchState(state).completed.includes(by);
    };
    /** Changes whenever a purchase or a research result could make something run better. */
    const hallKey = () => [hardwareOf(game)!.layoutRev, readQuantumState(state)?.grid.modules.length ?? 0,
      readResearchState(state).completed.length].join('/');
    const owned = () => (state.systems.evidence as { owned: string[] } | undefined)?.owned ?? [];

    function pendingResearch() {
      const done = completedResearch();
      const any = goal?.anyResearch && !goal.anyResearch.some((id) => done.has(id)) ? [goal.anyResearch[0]!] : [];
      return closure([...wantedUnlocks, ...goal?.research ?? [], ...any], done);
    }

    function doResearch() {
      if (readResearchState(state).active.length) return;
      const done = completedResearch();
      for (const id of pendingResearch()) {
        const def = research.get(id)!;
        if (def.prerequisites.some((pre) => !done.has(pre)) || state.resources.cash < def.costCash + reserve()) continue;
        if (game.dispatch({ type: 'research/start', id }).ok) return;
      }
    }

    /** Which planned slots are still to be bought, and which placed modules are not part of the plan. */
    function survey() {
      const open = [...slots];
      const spare = [];
      for (const module of hardwareOf(game)!.modules) {
        const at = open.findIndex((s) => s.defId === module.defId && s.x === module.x && s.y === module.y);
        if (at >= 0) open.splice(at, 1);
        else if (module.defId !== EXPANSION_PDU) spare.push(module);
      }
      return { open, spare };
    }

    const role = (defId: string) => {
      const { powerSupply, cooling, compute, memory } = mods.get(defId)!.stats;
      return powerSupply ? 0 : cooling ? 1 : compute ? 3 : memory ? 2 : 4;
    };
    /** Three minutes of upkeep and power, so bills never catch the player empty. */
    const reserve = () => {
      const { modules, metrics } = hardwareOf(game)!;
      const price = readEconomyState(state)?.energyPricePerKwh ?? 0;
      return 3 * (modules.reduce((sum, m) => sum + mods.get(m.defId)!.upkeepPerMin, 0) + metrics.powerDemandW / 1000 / 60 * price);
    };
    const remove = (uid: number) => game.dispatch({ type: 'hw/remove', uid });

    /** A hall that overheats gets one more chiller, the strongest it can pay for, as close to the processors as it fits. */
    function addCooling() {
      const hw = hardwareOf(game)!;
      const def = content.modules
        .filter((d) => d.stats.cooling && unlocked(d.id) && d.cost <= state.resources.cash - reserve())
        .sort((a, b) => b.stats.cooling! - a.stats.cooling!)[0];
      const processors = hw.modules.filter((m) => mods.get(m.defId)!.stats.compute);
      if (!def || !processors.length) return;
      const centre = (axis: 'x' | 'y') => processors.reduce((sum, m) => sum + m[axis], 0) / processors.length;
      const spot = Array.from({ length: hw.w * hw.h }, (_, i) => ({ x: i % hw.w, y: Math.floor(i / hw.w) }))
        .sort((a, b) => Math.hypot(a.x - centre('x'), a.y - centre('y')) - Math.hypot(b.x - centre('x'), b.y - centre('y')))
        .find(({ x, y }) => game.dispatch({ type: 'hw/place', defId: def.id, x, y }).ok);
      if (spot) cable(game);
    }

    /** Buys the next module of the role that is furthest behind the plan; old hardware is sold for room or money. */
    function buyModule(): boolean {
      const { open: planned, spare } = survey();
      if (!planned.length) {
        // Old hardware stays at work until the new hall runs short of power.
        if (!spare.length || hardwareOf(game)!.metrics.factors.power >= 1) return false;
        spare.forEach((m) => remove(m.uid));
        cable(game);
        return true;
      }
      const works = (defId: string) => role(defId) >= 2 && role(defId) <= 3;
      // Working processors and memory are not torn out to make room for a chiller while their successors are unbought.
      const successorsOpen = planned.some((s) => works(s.defId));
      // The temperature readout turns red: cooling comes first, whatever stands in its place.
      const { offline, maxTempC } = hardwareOf(game)!.metrics;
      const hot = offline || maxTempC > 75;
      const coolingLocked = planned.some((s) => role(s.defId) === 1 && !unlocked(s.defId));
      let open = planned.filter((s) => {
        // New processors wait for the planned cooling, and for the hall to cool down.
        if (role(s.defId) === 3 && (hot || coolingLocked)) return false;
        return unlocked(s.defId) && (works(s.defId) || !successorsOpen || hot ||
          !hardwareOf(game)!.modules.some((m) => works(m.defId) && overlaps(m, s)));
      });
      if (hot && open.some((s) => role(s.defId) === 1)) open = open.filter((s) => role(s.defId) === 1);
      if (!open.length) return false;
      const share = (kind: number) => open.filter((s) => role(s.defId) === kind).length /
        slots.filter((s) => role(s.defId) === kind).length;
      const slot = open.reduce((best, s) => share(role(s.defId)) > share(role(best.defId)) ||
        (share(role(s.defId)) === share(role(best.defId)) && role(s.defId) < role(best.defId)) ? s : best);
      const def = mods.get(slot.defId)!;
      const hw = hardwareOf(game)!;
      if (slot.y + def.size.h > hw.h) {
        const pdu = mods.get(EXPANSION_PDU)!;
        if (state.resources.cash < pdu.cost + reserve() || !game.dispatch({ type: 'ch3/expandFacility' }).ok) return false;
        cable(game);
        return true;
      }
      const blockers = hw.modules.filter((m) => overlaps(m, slot));
      const value = (m: { defId: string }) => salvageValue(mods.get(m.defId)!.cost);
      let funds = state.resources.cash + blockers.reduce((sum, m) => sum + value(m), 0) - reserve();
      const sold = [...blockers];
      // The last supply, processor or memory only goes when its own kind replaces it.
      const lastOfKind = (kind: number) => role(def.id) !== kind && blockers.some((m) => role(m.defId) === kind) &&
        hw.modules.every((m) => role(m.defId) !== kind || blockers.includes(m));
      if (lastOfKind(0) || lastOfKind(2) || lastOfKind(3)) return false;
      // Old modules of the same kind are traded in; the others keep working.
      if (funds < def.cost) {
        for (const m of spare.filter((m) => !blockers.includes(m) && role(m.defId) === role(def.id)).sort((a, b) => value(b) - value(a))) {
          if (funds >= def.cost) break;
          sold.push(m);
          funds += value(m);
        }
      }
      if (funds < def.cost) return false;
      sold.forEach((m) => remove(m.uid));
      const placed = game.dispatch({ type: 'hw/place', ...slot });
      cable(game);
      return placed.ok;
    }

    function quantumOpen() {
      const have = [...readQuantumState(state)?.grid.modules ?? []];
      const open = (layout.quantum ?? []).filter((id) => {
        const at = have.findIndex((m) => m.defId === id);
        if (at >= 0) have.splice(at, 1);
        return at < 0;
      });
      return { open, spare: have };
    }

    function buyQuantum() {
      if (!layout.quantum) return;
      game.dispatch({ type: 'quantum/chooseTechnology', technology: 'superconducting' });
      if (layout.quantum.includes('ch7-logical-qpu')) game.dispatch({ type: 'quantum/setCodeDistance', distance: 3 });
      const { open, spare } = quantumOpen();
      for (const defId of open.filter(unlocked)) {
        if (state.resources.cash - reserve() < mods.get(defId)!.cost) return;
        if (placeQuantum(game, defId)) continue;
        // Out of room: sell one old module and try again next second.
        if (spare.length) game.dispatch({ type: 'quantum/remove', uid: spare[0]!.uid });
        return;
      }
    }

    /** The quantum canvas's own commissioning run gives the first evidence its research asks for. */
    function commission() {
      if (pendingResearch().some((id) => research.get(id)!.requiresEvidence?.some((e) => !owned().includes(e)))) {
        game.dispatch({ type: 'quantum/run', kind: 'commissioning' });
      }
    }

    const hallDone = () => !survey().open.length && !quantumOpen().open.length;

    const watched = new Map<string, { done: number; sec: number }>();
    /** Contracts whose progress bar crawled on this hall. */
    const hopeless = new Map<string, string>();
    /** How long the player is prepared to wait: an hour for what the goal needs, half as long for anything else. */
    const patience = (needed: boolean) => needed ? 3_600 : 1_800;

    /** Whether the goal, its research or the epilogue cannot do without a contract. */
    function neededNow() {
      const completed = (readTaskState(state)?.completed ?? []).map((id) => tasks.get(id)!);
      const tags = (goal?.completedTaskTags ?? []).filter((tag) => !completed.some((t) => t.tags.includes(tag)));
      const evidence = pendingResearch().flatMap((id) => research.get(id)!.requiresEvidence ?? [])
        .filter((id) => !owned().includes(id));
      // A service never counts as delivered, so it covers no tag of the goal.
      return (t: TaskDef) => t.id === capstone?.id ||
        (t.kind !== 'service' && tags.some((tag) => t.tags.includes(tag))) ||
        evidence.some((id) => t.grantsEvidence?.includes(id));
    }

    /** A contract that would take longer than that at its current pace is dropped. */
    function dropStalled(sec: number) {
      const running = readTaskState(state)?.active ?? [];
      for (const id of watched.keys()) if (!running.some((a) => a.taskId === id)) watched.delete(id);
      for (const active of [...running]) {
        const id = active.taskId;
        const done = doneWork(active);
        const seen = watched.get(id);
        if (seen && sec - seen.sec < 60) continue;
        watched.set(id, { done, sec });
        const def = tasks.get(id)!;
        const limit = patience(neededNow()(def));
        if (!seen || totalWork(active) - done <= limit * (done - seen.done) / (sec - seen.sec)) continue;
        // The penalty for walking out must not empty the till.
        if (state.resources.cash < 0.1 * def.pay + reserve()) continue;
        if (game.dispatch({ type: 'task/abandon', taskId: id }).ok) hopeless.set(id, hallKey());
        watched.delete(id);
      }
    }

    /** A hybrid contract also waits for the quantum machine, at half its readout when it shares the hall. */
    function quantumSec(def: TaskDef) {
      const hybrid = def.eraRange.from.startsWith('ch7-') && !def.tags.includes('CLASSICAL') &&
        def.tags.some((tag) => tag === 'QUANTUM' || tag === 'HYBRID' || tag === 'ERROR-CORRECTION');
      if (!hybrid) return 0;
      const metrics = readQuantumState(state)?.metrics;
      return def.work / (0.5 * Math.min(metrics?.quantumWorkPerSec ?? 0, metrics?.controlWorkPerSec ?? 0));
    }

    /** One project for what the goal still misses or what pays best, and one service for income meanwhile. */
    function takeContracts() {
      const ts = readTaskState(state);
      if (!ts) return;
      const pending = pendingResearch().map((id) => research.get(id)!);
      const needRD = pending.reduce((sum, def) => sum + def.costRD, 0) > state.resources.researchData;
      const needRep = state.resources.reputation < (goal?.minReputation ?? 0);
      const shortOfCash = state.resources.cash < 3 * reserve();
      const needed = neededNow();
      const memory = hardwareOf(game)!.modules.reduce((sum, m) => sum + (mods.get(m.defId)!.stats.memory ?? 0), 0);
      const project = ts.active.map((a) => tasks.get(a.taskId)!).find((t) => t.kind !== 'service');
      const service = ts.active.map((a) => tasks.get(a.taskId)!).find((t) => t.kind === 'service');
      // What the goal needs gets most of the compute; a service beside it keeps ticking over.
      if (project && needed(project)) game.dispatch({ type: 'task/setWeight', taskId: project.id, weight: 4 });

      const offers = ts.offers.map(({ taskId }) => {
        const def = tasks.get(taskId)!;
        // Short memory slows the contract down; the player allows for it when reading the estimate.
        const sec = Math.max(estimateFinish(state, taskId, def) * Math.max(1, def.memory / memory), quantumSec(def));
        // What the goal needs is worth delivering late; anything else must meet its deadline.
        const wanted = needed(def);
        const usable = sec < (wanted ? patience(true) : def.deadlineSec ?? patience(false)) &&
          hopeless.get(def.id) !== hallKey();
        // Both contracts have to fit in memory side by side.
        const beside = (def.kind === 'service' ? project : service)?.memory ?? 0;
        const worth = shortOfCash ? def.pay : needRD && def.researchData ? def.researchData
          : needRep ? def.reputation : def.pay;
        return { def, wanted, usable, fits: beside + def.memory <= memory, score: worth / sec };
      }).sort((a, b) => Number(b.wanted) - Number(a.wanted) || b.score - a.score);

      for (const o of offers) {
        const running = o.def.kind === 'service' ? service : project;
        if (!o.usable || (!o.wanted && o.score <= 0)) continue;
        // A service the goal does not need makes way, for its memory or its slot, to what it does need.
        const evict = o.wanted && service && !needed(service) && (running === service || (!running && !o.fits));
        if (evict) game.dispatch({ type: 'task/abandon', taskId: service.id });
        else if (running || !o.fits) continue;
        if (game.dispatch({ type: 'task/accept', taskId: o.def.id }).ok) return;
      }
      // Make room for new offers. Declining a military contract removes it for good, so civil ones go.
      if (ts.offers.length < 5) return;
      const dud = offers.filter((o) => (!o.wanted || !o.usable) && !o.def.military).at(-1);
      if (dud) game.dispatch({ type: 'task/decline', taskId: dud.def.id });
    }

    /** A benchmark is run once on every hall that comes near its mark. */
    const tried = new Map<string, string>();
    function certify() {
      const bench = state.systems.benchmark as BenchmarkState | undefined;
      if (bench?.active) return;
      const { metrics } = hardwareOf(game)!;
      const next = benchmarks.find((b) => !bench?.certified.includes(b.id) && tried.get(b.id) !== hallKey() &&
        metrics.usefulFlops >= 0.8 * (b.minAvgUsefulFlops ?? 0));
      if (next && game.dispatch({ type: 'bench/start', id: next.id }).ok) tried.set(next.id, hallKey());
    }

    game.advance(100);
    let sec = 0;
    let advanced = false;
    for (; sec <= limitSec && !economyStopped(state); sec++) {
      if (readCampaignState(state)?.pending && hallDone() && game.dispatch({ type: 'campaign/advance' }).ok) {
        advanced = true;
        break;
      }
      doResearch();
      game.dispatch({ type: 'ch6/choosePrimary', architecture: 'photonics' });
      while (buyModule());
      // A readout still red after all the buying calls for a stopgap chiller.
      const { offline, maxTempC } = hardwareOf(game)!.metrics;
      if (sec % 20 === 10 && (offline || maxTempC > 85)) addCooling();
      buyQuantum();
      commission();
      dropStalled(sec);
      takeContracts();
      certify();
      game.advance(1000);
    }

    const bench = state.systems.benchmark as BenchmarkState | undefined;
    return {
      advanced,
      minutes: sec / 60,
      /** What is still missing, for reading a failure. */
      status: {
        cash: Math.round(state.resources.cash), reputation: state.resources.reputation,
        missing: [...survey().open.map((s) => s.defId), ...quantumOpen().open], research: pendingResearch(),
        benchmarks: benchmarks.filter((b) => !bench?.certified.includes(b.id)).map((b) => b.id),
        maxTempC: Math.round(hardwareOf(game)!.metrics.maxTempC),
        active: readTaskState(state)?.active.map((a) => a.taskId), bankrupt: economyStopped(state),
      },
    };
  }

  return { play };
}
