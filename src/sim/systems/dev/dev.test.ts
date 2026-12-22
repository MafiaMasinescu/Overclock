import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../../content';
import type { Content, EventDef, ResearchDef, TaskDef } from '../../../content';
import { exportSave, importSave } from '../../../persistence/saves';
import { MAX_DEV_BALANCE, type Command } from '../../commands';
import { loadGame } from '../../engine';
import type { Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import type { HardwareState } from '../hardware';
import { puzzles } from '../plugboard';
import { getPrologue, PROLOGUE_TUNING } from '../prologue';
import { readResearchState } from '../research';
import { readTaskState, TASK_TUNING } from '../tasks';
import { readDevState } from './index';
import type { DevCommand } from './index';
import { STARTER_CASH } from './starter-cash';

const firstEra = CONTENT.eras[0]!;
const laterEra = CONTENT.eras[1]!;
const baseResearch = CONTENT.research[0]!;
const research: ResearchDef = {
  ...baseResearch, id: 'dev-test-later-research', era: laterEra.id,
  costCash: 50_000, costRD: 50_000, prerequisites: [baseResearch.id], successChance: 0.01,
  requiresEvidence: ['dev-test-evidence'], effects: [],
};
const project: TaskDef = {
  ...CONTENT.tasks[0]!, id: 'dev-test-project', kind: 'project', deadlineSec: 1,
  eraRange: { from: firstEra.id, to: firstEra.id },
  grantsEvidence: ['dev-test-evidence'], pay: 400, researchData: 20, reputation: 3,
};
const service: TaskDef = { ...project, id: 'dev-test-service', kind: 'service', deadlineSec: null };
const heatWave: EventDef = {
  ...CONTENT.events[0]!, id: 'dev-test-heat-wave', effects: [{ type: 'ambientHeat', deltaC: 10, durationSec: 1 }],
};
const fixture: Content = {
  ...CONTENT, research: [...CONTENT.research, research], tasks: [project, service], events: [...CONTENT.events, heatWave],
};

function dispatch(game: Engine, command: Command): void {
  expect(game.dispatch(command), JSON.stringify(command)).toEqual({ ok: true });
}

function dev(game: Engine, command: DevCommand): void {
  dispatch(game, command);
  expect(game.getState().eventLog.at(-1)).toMatchObject({ kind: 'dev/used', data: { command: command.type } });
}

function setup(content = fixture): Engine {
  const game = createFullGame(7, content);
  dev(game, { type: 'dev/enable' });
  return game;
}

function chapter(): Engine {
  const game = setup();
  dev(game, { type: 'dev/skipPrologue' });
  return game;
}

function place(game: Engine, defId: string, x: number, y: number): void {
  dispatch(game, { type: 'hw/place', defId, x, y });
}

function hardware(game: Engine): HardwareState {
  return game.getState().systems.hardware as HardwareState;
}

describe('dev commands', () => {
  it('rejects every privileged command until enabled', () => {
    const game = createFullGame(7, fixture);
    const commands: DevCommand[] = [
      { type: 'dev/addResources', cash: 1, researchData: 1, reputation: 1 },
      { type: 'dev/grantEvidence', id: 'dev-test-evidence' }, { type: 'dev/unlockAll' },
      { type: 'dev/completeResearch', id: 'all' }, { type: 'dev/unlockModule', id: 'ch0-air-chiller' },
      { type: 'dev/completeTask', id: project.id }, { type: 'dev/skipPrologue' },
      { type: 'dev/jumpToEra', eraId: laterEra.id }, { type: 'dev/setSpeed', speed: 100 },
      { type: 'dev/freezeHeat' }, { type: 'dev/disableBreakdowns' }, { type: 'dev/infiniteMoney' },
      { type: 'dev/triggerEvent', id: heatWave.id }, { type: 'dev/jumpToYear', year: laterEra.startYear },
    ];
    const before = game.snapshot();
    for (const command of commands) expect(game.dispatch(command)).toEqual({ ok: false, error: `dev mode is off: ${command.type}` });
    expect(game.snapshot()).toBe(before);
  });

  it('keeps the dev marker permanent across repeated enables and save export/import', () => {
    const game = setup();
    dev(game, { type: 'dev/enable' });
    expect(game.dispatch({ type: 'dev/disable' }).ok).toBe(false);
    expect(game.getState().flags).toEqual({ dev: true, devEverUsed: true, skipPlugboard: false });
    expect(game.getState().eventLog.filter(({ kind }) => kind === 'dev/enabled')).toHaveLength(1);
    const exported = exportSave(game);
    expect(JSON.parse(exported).preview.dev).toBe(true);
    const loaded = importSave(exported, fixture, createFullGameSystems(fixture));
    if (!loaded.ok) throw new Error(loaded.detail);
    expect(loaded.engine.getState().flags).toEqual({ dev: true, devEverUsed: true, skipPlugboard: false });
    dev(loaded.engine, { type: 'dev/addResources', cash: 5 });
  });

  it('adds cash, Research Data and reputation and rejects invalid amounts', () => {
    const game = setup();
    dev(game, { type: 'dev/addResources', cash: 50, researchData: 20, reputation: 3 });
    expect(game.getState().resources).toEqual({ cash: 50, researchData: 20, reputation: 3 });
    expect(game.dispatch({ type: 'dev/addResources', cash: Infinity }).ok).toBe(false);
    expect(game.getState().resources.cash).toBe(50);
  });

  it('rejects dev resource commands atomically when a resulting balance exceeds the cap', () => {
    const game = setup();
    dev(game, { type: 'dev/addResources', cash: MAX_DEV_BALANCE });
    const before = game.snapshot();
    for (const command of [
      { type: 'dev/addResources', cash: 1, reputation: 5 },
      { type: 'dev/addResources', researchData: 1e308 },
      { type: 'dev/addResources', reputation: -MAX_DEV_BALANCE - 1 },
    ]) {
      expect(game.dispatch(command).ok).toBe(false);
      expect(game.snapshot()).toBe(before);
    }
    expect(loadGame(game.snapshot(), fixture, createFullGameSystems(fixture)).snapshot()).toBe(before);
  });

  it('grants known evidence once and rejects unknown evidence', () => {
    const game = setup();
    dev(game, { type: 'dev/grantEvidence', id: 'dev-test-evidence' });
    dev(game, { type: 'dev/grantEvidence', id: 'dev-test-evidence' });
    expect(game.getState().systems.evidence).toEqual({ owned: ['dev-test-evidence'] });
    expect(game.dispatch({ type: 'dev/grantEvidence', id: 'missing' }).ok).toBe(false);
    expect(() => loadGame(game.snapshot(), fixture, createFullGameSystems(fixture))).not.toThrow();
  });

  it('completes one research regardless of era and requirements, or all in the current era', () => {
    const game = setup();
    dev(game, { type: 'dev/completeResearch', id: research.id });
    expect(readResearchState(game.getState()).completed).toEqual([research.id]);
    expect(game.getState().resources).toEqual({ cash: 0, researchData: 0, reputation: 0 });
    const other = setup();
    dev(other, { type: 'dev/completeResearch', id: 'all' });
    expect(readResearchState(other.getState()).completed).toEqual(
      fixture.research.filter(({ era }) => era === firstEra.id).map(({ id }) => id),
    );
    expect(other.dispatch({ type: 'dev/completeResearch', id: 'missing' }).ok).toBe(false);
  });

  it('unlocks an individual module through the normal placement command, including after loading', () => {
    const game = chapter();
    const command = { type: 'hw/place', defId: 'ch0-air-chiller', x: 0, y: 0 };
    expect(game.dispatch(command).ok).toBe(false);
    dev(game, { type: 'dev/unlockModule', id: command.defId });
    const loaded = loadGame(game.snapshot(), fixture, createFullGameSystems(fixture));
    dispatch(loaded, command);
    expect(hardware(loaded).modules[0]?.defId).toBe(command.defId);
    expect(loaded.dispatch(command).ok).toBe(false);
    expect(game.dispatch({ type: 'dev/unlockModule', id: 'missing' }).ok).toBe(false);
  });

  it('instantly finishes a held, late project and applies its normal rewards once', () => {
    const game = chapter();
    game.advance(100);
    readTaskState(game.getState())!.offers.find(({ taskId }) => taskId === project.id)!.payFactor = 0.6;
    dispatch(game, { type: 'task/accept', taskId: project.id });
    dispatch(game, { type: 'task/hold', taskId: project.id });
    game.advance(10_000);
    const cash = game.getState().resources.cash;
    const tick = game.getState().tick;
    dev(game, { type: 'dev/completeTask', id: project.id });
    expect(readTaskState(game.getState())).toMatchObject({ active: [], completed: [project.id] });
    expect(game.getState().tick).toBe(tick);
    expect(game.getState().resources).toEqual({
      cash: cash + project.pay * TASK_TUNING.lateFloor * 0.6, researchData: project.researchData, reputation: project.reputation,
    });
    expect(game.getState().systems.evidence).toEqual({ owned: ['dev-test-evidence'] });
    expect(game.getState().eventLog.at(-2)).toMatchObject({ kind: 'task/completed', data: { late: true } });
    expect(game.dispatch({ type: 'dev/completeTask', id: project.id }).ok).toBe(false);
  });

  it('pays only outstanding service work and keeps the service repeatable', () => {
    const game = chapter();
    place(game, 'ch0-generator', 0, 0);
    place(game, 'ch0-tube-bank', 0, 1);
    game.advance(100);
    dispatch(game, { type: 'task/accept', taskId: service.id });
    const cash = game.getState().resources.cash;
    game.advance(1000);
    expect(readTaskState(game.getState())?.active[0]?.paid).toBeGreaterThan(0);
    dev(game, { type: 'dev/completeTask', id: service.id });
    expect(game.getState().resources.cash).toBeCloseTo(cash + service.pay);
    expect(readTaskState(game.getState())).toMatchObject({ active: [], completed: [] });
  });

  it('skips the prologue immediately and advances the calendar on the next tick', () => {
    const game = chapter();
    expect(getPrologue(game.getState())?.phase).toBe('skipped');
    const cash = game.getState().resources.cash;
    expect(cash).toBeGreaterThanOrEqual(PROLOGUE_TUNING.skip.bonusCash);
    dev(game, { type: 'dev/skipPrologue' });
    expect(game.getState().resources.cash).toBe(cash);
    game.advance(100);
    expect(game.getState().calendar.dayOfYear).toBeGreaterThan(1);
  });

  it('sets fractional speeds and the 100x limit', () => {
    const game = setup();
    dev(game, { type: 'dev/setSpeed', speed: 1.5 });
    expect(game.getState().speed).toBe(1.5);
    dev(game, { type: 'dev/setSpeed', speed: 100 });
    game.advance(10);
    expect(game.getState().tick).toBe(10);
    for (const speed of [0, NaN, 100.01]) expect(game.dispatch({ type: 'dev/setSpeed', speed }).ok).toBe(false);
    expect(game.getState().speed).toBe(100);
  });

  it('freezes heat at ambient, clears shutdown and resumes heating after the toggle is off', () => {
    const game = chapter();
    place(game, 'ch0-generator', 0, 0);
    place(game, 'ch0-tube-bank', 1, 0);
    const hw = hardware(game);
    hw.temps.fill(200);
    game.advance(100);
    expect(hw.offline).toBe(true);
    dev(game, { type: 'dev/freezeHeat', enabled: true });
    expect(hw.offline).toBe(false);
    game.advance(2000);
    expect(hw.temps.every((temp) => temp === hw.ambientC)).toBe(true);
    expect(hw.metrics).toMatchObject({ offline: false, maxTempC: hw.ambientC });
    dev(game, { type: 'dev/freezeHeat' });
    game.advance(100);
    expect(hw.metrics.maxTempC).toBeGreaterThan(hw.ambientC);
  });

  it('places a locked module through the normal command after unlocking all modules', () => {
    const game = chapter();
    const command = { type: 'hw/place', defId: 'ch0-air-chiller', x: 0, y: 0 };
    expect(game.dispatch(command).ok).toBe(false);
    dev(game, { type: 'dev/unlockAll' });
    dispatch(game, command);
    expect(hardware(game).modules[0]?.defId).toBe(command.defId);
  });

  it('can suppress thermal shutdowns while leaving the hardware hot', () => {
    const game = chapter();
    place(game, 'ch0-generator', 0, 0);
    const hw = hardware(game);
    hw.temps.fill(200);
    dev(game, { type: 'dev/disableBreakdowns' });
    game.advance(100);
    expect(hw.offline).toBe(false);
    expect(hw.metrics.maxTempC).toBeGreaterThan(100);
    dev(game, { type: 'dev/disableBreakdowns' });
    game.advance(100);
    expect(hw.offline).toBe(true);
  });

  it('covers unaffordable purchases without reducing cash until infinite money is toggled off', () => {
    const game = chapter();
    dev(game, { type: 'dev/addResources', cash: -game.getState().resources.cash });
    dev(game, { type: 'dev/infiniteMoney' });
    expect(readDevState(game.getState())?.infiniteMoney).toBe(true);
    place(game, 'ch0-generator', 0, 0);
    expect(game.getState().resources.cash).toBe(0);
    dispatch(game, { type: 'hw/remove', uid: hardware(game).modules[0]!.uid });
    expect(game.getState().resources.cash).toBeGreaterThan(0);
    dev(game, { type: 'dev/infiniteMoney', enabled: false });
    expect(game.dispatch({ type: 'hw/place', defId: 'ch0-generator', x: 0, y: 0 }).ok).toBe(false);
  });

  it('triggers instant rewards and replaces the active timed event on demand', () => {
    const game = chapter();
    place(game, 'ch0-generator', 0, 0);
    game.advance(100);
    const supply = hardware(game).metrics.powerSupplyW;
    const ambient = hardware(game).ambientC;
    const cash = game.getState().resources.cash;
    dev(game, { type: 'dev/triggerEvent', id: 'ch0-census-advance' });
    expect(game.getState().resources.cash).toBe(cash + 700);
    dev(game, { type: 'dev/triggerEvent', id: 'ch0-utility-brownout' });
    game.advance(100);
    expect(hardware(game).metrics.powerSupplyW).toBeLessThan(supply);
    dev(game, { type: 'dev/triggerEvent', id: heatWave.id });
    expect(game.dispatch({ type: 'dev/triggerEvent', id: 'missing' }).ok).toBe(false);
    expect(game.getState().eventLog).toContainEqual(expect.objectContaining({
      kind: 'event/ended', data: { id: 'ch0-utility-brownout' },
    }));
    game.advance(100);
    expect(hardware(game).metrics.powerSupplyW).toBeCloseTo(supply);
    expect(hardware(game).ambientC).toBe(ambient + 10);
  });
});

describe('era jumps', () => {
  it.each(CONTENT.eras)('jumps to $id, loads and runs 60 sim seconds', (era) => {
    const game = setup(CONTENT);
    const range = CONTENT.eras.slice(0, CONTENT.eras.indexOf(era));
    dev(game, { type: 'dev/jumpToEra', eraId: era.id });
    expect(game.getState().calendar).toEqual({ eraId: era.id, year: era.startYear, dayOfYear: 1, overdue: false });
    expect(STARTER_CASH[era.id]).toBeGreaterThan(0);
    expect(game.getState().resources.cash).toBe(STARTER_CASH[era.id]);
    const { completed } = readResearchState(game.getState());
    const earlier = CONTENT.research.filter((def) => range.some(({ id }) => id === def.era));
    const groups = new Set(earlier.flatMap(({ exclusiveGroup }) => exclusiveGroup ?? []));
    groups.delete('qubit-technology'); // chosen through a quantum command, never by a jump
    const done = earlier.filter(({ id }) => completed.includes(id));
    expect(done.flatMap(({ exclusiveGroup }) => exclusiveGroup ?? [])).toEqual([...groups]);
    // Only the branches not taken, and research that builds on them, stay open.
    for (const def of earlier) {
      if (!def.exclusiveGroup) expect(completed.includes(def.id)).toBe(def.prerequisites.every((id) => completed.includes(id)));
    }
    const loaded = loadGame(game.snapshot(), CONTENT, createFullGameSystems(CONTENT));
    for (let i = 0; i < 60; i++) loaded.advance(1000);
    expect(loaded.getState().simSeconds).toBe(60);
    const { calendar } = loaded.getState();
    expect(calendar.eraId).toBe(era.id);
    expect((calendar.year - era.startYear) * 365 + calendar.dayOfYear).toBeCloseTo(1 + 60 * era.daysPerSecond);
    expect(() => loadGame(loaded.snapshot(), CONTENT, createFullGameSystems(CONTENT))).not.toThrow();
  });

  it('bypasses the active plugboard tutorial while retaining the destination date', () => {
    const game = setup();
    for (let i = 0; i < PROLOGUE_TUNING.machine.autoArrivalSeconds / 30; i++) game.advance(30_000);
    expect(getPrologue(game.getState())?.phase).toBe('machine');
    dev(game, { type: 'dev/jumpToEra', eraId: laterEra.id });
    expect(game.getState().calendar.eraId).toBe(laterEra.id);
    expect(game.getState().systems.plugboard).toMatchObject({ solved: puzzles.map(({ id }) => id) });
    game.advance(100);
    expect(game.getState().calendar.dayOfYear).toBeGreaterThan(1);
    expect(() => loadGame(game.snapshot(), fixture, createFullGameSystems(fixture))).not.toThrow();
  });

  it('resets research on backward jumps, clears out-of-era jobs and rejects unknown destinations', () => {
    const game = chapter();
    dev(game, { type: 'dev/jumpToEra', eraId: laterEra.id });
    dev(game, { type: 'dev/jumpToEra', eraId: firstEra.id });
    expect(readResearchState(game.getState()).completed).toEqual([]);
    game.advance(100);
    dispatch(game, { type: 'task/accept', taskId: project.id });
    dev(game, { type: 'dev/jumpToEra', eraId: laterEra.id });
    expect(readTaskState(game.getState())?.active).toEqual([]);
    const before = game.snapshot();
    expect(game.dispatch({ type: 'dev/jumpToEra', eraId: 'missing' }).ok).toBe(false);
    expect(game.snapshot()).toBe(before);
  });
});
