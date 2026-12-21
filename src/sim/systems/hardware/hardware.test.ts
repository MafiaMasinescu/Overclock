import { describe, expect, it } from 'vitest';
import { CH0_MODULES } from '../../../content/ch0/modules';
import type { ModuleDef } from '../../../content/schema';
import { createGame, loadGame } from '../../engine';
import type { Engine } from '../../engine';
import { testContent } from '../../testkit';
import {
  createHardwareSystem,
  ensureHardwareState,
  evaluateLayout,
  footprintDistance,
  HW_TUNING,
  setHardwareInputs,
  stabilityFactor,
  thermalFactor,
} from './index';
import type { Connectivity, HardwareState, OverclockProfile, PlacedModule } from './index';

const GEN = 'ch0-generator';
const TUBE = 'ch0-tube-bank';
const DRUM = 'ch0-drum';
const DELAY = 'ch0-delay-line';
const FAN = 'ch0-fan';

// Keep the geometry and operating points used by the physics scenarios fixed.
const fixtures: Partial<Record<string, Partial<ModuleDef>>> = {
  [GEN]: { stats: { powerSupply: 4, heat: 0.15 } },
  [TUBE]: { size: { w: 1, h: 1 }, stats: { compute: 1, powerDraw: 2.5, heat: 2.2, reliability: 0.95 } },
  [DRUM]: { stats: { memory: 4, powerDraw: 0.8, heat: 0.5 } },
  [DELAY]: { size: { w: 1, h: 1 }, stats: { memory: 2, powerDraw: 0.4, heat: 0.3 } },
  [FAN]: { stats: { cooling: 2.2, coolingRadius: 1, powerDraw: 0.5 } },
  'ch0-air-chiller': { stats: { cooling: 6, coolingRadius: 2, powerDraw: 2 } },
};
const defs: readonly ModuleDef[] = CH0_MODULES.map((def) => ({ ...def, ...fixtures[def.id] }));

function newGame(opts: { cash?: number; grid?: { w: number; h: number }; connectivity?: Connectivity } = {}): Engine {
  const engine = createGame(1, testContent, [createHardwareSystem(defs, { grid: opts.grid, connectivity: opts.connectivity })]);
  engine.dispatch({ type: 'dev/enable' });
  engine.dispatch({ type: 'dev/addResources', cash: opts.cash ?? 1_000_000 });
  return engine;
}

const hwOf = (e: Engine): HardwareState => ensureHardwareState(e.getState());

function put(e: Engine, defId: string, x: number, y: number, rot = 0): void {
  const r = e.dispatch({ type: 'hw/place', defId, x, y, rot });
  if (!r.ok) throw new Error(`place ${defId}@${x},${y}: ${r.error}`);
}

function run(e: Engine, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 10); i++) e.advance(100);
}

/** `gens` generators in column 0, a tube cluster of `tubes` in a 3-wide block, memory on the right. */
function build(e: Engine, opts: { tubes: number; gens: number; memory?: string[]; fans?: Array<[number, number]> }): void {
  for (let i = 0; i < opts.gens; i++) put(e, GEN, 0, i);
  for (let i = 0; i < opts.tubes; i++) put(e, TUBE, 1 + (i % 3), 1 + Math.floor(i / 3));
  (opts.memory ?? []).forEach((id, i) => put(e, id, 5, 1 + i * 2));
  for (const [x, y] of opts.fans ?? []) put(e, FAN, x, y);
}

function layoutOf(e: Engine): PlacedModule[] {
  return hwOf(e).modules.map((m) => ({ ...m }));
}

describe('placement', () => {
  it('places, deducts cost, rejects bounds / overlap / cash / unknown ids', () => {
    const e = newGame({ cash: 1000, grid: { w: 8, h: 6 } });
    expect(e.dispatch({ type: 'hw/place', defId: TUBE, x: 0, y: 0 }).ok).toBe(true);
    expect(e.getState().resources.cash).toBe(300);
    expect(hwOf(e).modules).toHaveLength(1);
    expect(e.dispatch({ type: 'hw/place', defId: FAN, x: 0, y: 0 })).toEqual({ ok: false, error: 'cells occupied' });
    expect(e.dispatch({ type: 'hw/place', defId: FAN, x: 8, y: 0 })).toEqual({ ok: false, error: 'out of bounds' });
    expect(e.dispatch({ type: 'hw/place', defId: FAN, x: -1, y: 0 }).ok).toBe(false);
    expect(e.dispatch({ type: 'hw/place', defId: GEN, x: 1, y: 0 })).toEqual({ ok: false, error: 'not enough cash' });
    expect(e.dispatch({ type: 'hw/place', defId: 'nope', x: 1, y: 0 }).ok).toBe(false);
    expect(e.dispatch({ type: 'hw/place', defId: FAN, x: 1.5, y: 0 }).ok).toBe(false);
    expect(e.getState().resources.cash).toBe(300);
  });

  it('uses the rotated multi-cell footprint for bounds and overlap', () => {
    const e = newGame({ grid: { w: 4, h: 3 } });
    put(e, DRUM, 3, 0); // 1x2 at column 3, rows 0..1
    expect(e.dispatch({ type: 'hw/place', defId: DRUM, x: 3, y: 1 }).ok).toBe(false); // overlaps row 1
    expect(e.dispatch({ type: 'hw/place', defId: DRUM, x: 3, y: 2 }).ok).toBe(false); // runs off the bottom
    expect(e.dispatch({ type: 'hw/place', defId: DRUM, x: 2, y: 0, rot: 1 }).ok).toBe(false); // rotated 2x1 overlaps (3,0)
    expect(e.dispatch({ type: 'hw/place', defId: DRUM, x: 0, y: 2, rot: 1 }).ok).toBe(true); // 2x1 fits in the last row
    expect(e.dispatch({ type: 'hw/place', defId: DRUM, x: 3, y: 2, rot: 1 }).ok).toBe(false); // 2x1 at x=3 leaves the grid
  });

  it('rotates in place only when it fits, and only rotatable modules', () => {
    const e = newGame({ grid: { w: 4, h: 4 } });
    put(e, DRUM, 0, 0);
    put(e, FAN, 1, 0);
    const [drum, fan] = hwOf(e).modules;
    expect(e.dispatch({ type: 'hw/rotate', uid: drum!.uid }).ok).toBe(false); // 2x1 would hit the fan
    expect(e.dispatch({ type: 'hw/rotate', uid: fan!.uid }).ok).toBe(false); // not rotatable
    e.dispatch({ type: 'hw/remove', uid: fan!.uid });
    expect(e.dispatch({ type: 'hw/rotate', uid: drum!.uid }).ok).toBe(true);
    expect(hwOf(e).modules[0]!.rot).toBe(1);
    expect(e.dispatch({ type: 'hw/rotate', uid: 999 }).ok).toBe(false);
  });

  it('removing returns the 35% salvage value', () => {
    const e = newGame({ cash: 1000 });
    put(e, TUBE, 0, 0);
    const uid = hwOf(e).modules[0]!.uid;
    expect(e.dispatch({ type: 'hw/remove', uid }).ok).toBe(true);
    expect(e.getState().resources.cash).toBe(300 + 245);
    expect(hwOf(e).modules).toHaveLength(0);
  });

  it('validates profile, manual and protection commands', () => {
    const e = newGame();
    expect(e.dispatch({ type: 'hw/setProfile', profile: 'boost' }).ok).toBe(true);
    expect(hwOf(e).profile).toBe('boost');
    expect(e.dispatch({ type: 'hw/setProfile', profile: 'turbo' }).ok).toBe(false);
    expect(e.dispatch({ type: 'hw/setManual', freq: 1.7, volt: 1 }).ok).toBe(false);
    expect(e.dispatch({ type: 'hw/setManual', freq: 1, volt: 0.8 }).ok).toBe(false);
    expect(e.dispatch({ type: 'hw/setManual', freq: 1.4, volt: 1.1 }).ok).toBe(true);
    expect(hwOf(e)).toMatchObject({ profile: 'manual', manual: { freq: 1.4, volt: 1.1 } });
    expect(e.dispatch({ type: 'hw/setThermalProtection', enabled: false }).ok).toBe(true);
    expect(hwOf(e).thermalProtection).toBe(false);
    expect(e.dispatch({ type: 'hw/setThermalProtection', enabled: 'no' }).ok).toBe(false);
  });
});

describe('physics', () => {
  it('a single tube lands in the 10^2..10^3 FLOPS range of Ch0', () => {
    const r = evaluateLayout([{ uid: 1, defId: GEN, x: 0, y: 0, rot: 0 }, { uid: 2, defId: TUBE, x: 1, y: 0, rot: 0 }, { uid: 3, defId: DRUM, x: 2, y: 0, rot: 0 }], { mode: 'balanced' }, defs, {}, 30);
    expect(r.final.usefulFlops).toBeGreaterThan(100);
    expect(r.final.usefulFlops).toBeLessThan(1000);
    expect(r.final.powerSupplyW).toBe(4000);
  });

  it('a power shortfall lowers useful compute and the power factor', () => {
    const rich = newGame();
    build(rich, { tubes: 4, gens: 4, memory: [DRUM] });
    const poor = newGame();
    build(poor, { tubes: 4, gens: 1, memory: [DRUM] });
    run(rich, 20);
    run(poor, 20);
    const a = hwOf(rich).metrics;
    const b = hwOf(poor).metrics;
    expect(a.factors.power).toBe(1);
    expect(b.factors.power).toBeLessThan(0.5);
    expect(b.usefulFlops).toBeLessThan(a.usefulFlops * 0.5);
    expect(b.powerDemandW).toBeGreaterThan(b.powerSupplyW);
    expect(b.limitingFactor).toBe('power');
  });

  it('Boost raises theoretical compute and heat (cool, well-powered layout)', () => {
    const e = newGame();
    build(e, { tubes: 3, gens: 4, memory: [DRUM], fans: [[4, 1]] });
    const l = layoutOf(e);
    const bal = evaluateLayout(l, { mode: 'balanced' }, defs, {}, 90);
    const boost = evaluateLayout(l, { mode: 'boost' }, defs, {}, 90);
    expect(boost.final.theoreticalFlops).toBeCloseTo(bal.final.theoreticalFlops * 1.25, 5);
    expect(boost.final.usefulFlops).toBeGreaterThan(bal.final.usefulFlops * 1.15);
    expect(boost.final.maxTempC).toBeGreaterThan(bal.final.maxTempC + 5);
    expect(boost.final.powerDemandW).toBeGreaterThan(bal.final.powerDemandW);
  });

  it('memory-bound: Boost barely improves useful compute (the minute-8 moment)', () => {
    const e = newGame();
    build(e, { tubes: 3, gens: 5, memory: [DELAY], fans: [[4, 1], [4, 2]] });
    const l = layoutOf(e);
    // a task holding 10 memory units on a single 2-unit delay line
    const bound = { memoryDemand: 10 };
    const bal = evaluateLayout(l, { mode: 'balanced' }, defs, bound, 90).final;
    const boost = evaluateLayout(l, { mode: 'boost' }, defs, bound, 90).final;
    expect(boost.theoreticalFlops / bal.theoreticalFlops).toBeCloseTo(1.25, 5);
    expect(boost.usefulFlops / bal.usefulFlops).toBeLessThan(1.05);
    expect(bal.limitingFactor).toBe('memory');
    expect(boost.limitingFactor).toBe('memory');
    expect(boost.factors.memory).toBeLessThan(bal.factors.memory);
    // control: with no memory pressure the same Boost helps a lot
    const freeBal = evaluateLayout(l, { mode: 'balanced' }, defs, {}, 90).final;
    const freeBoost = evaluateLayout(l, { mode: 'boost' }, defs, {}, 90).final;
    expect(freeBoost.usefulFlops / freeBal.usefulFlops).toBeGreaterThan(1.15);
    // and more memory fixes it
    const more = evaluateLayout([...l, { uid: 99, defId: DRUM, x: 6, y: 1, rot: 0 }, { uid: 98, defId: DRUM, x: 6, y: 3, rot: 0 }], { mode: 'balanced' }, defs, bound, 90).final;
    expect(more.usefulFlops).toBeGreaterThan(bal.usefulFlops * 1.5);
  });

  it('a fan lowers the temperature of neighbouring modules', () => {
    const layout = (withFan: boolean): Engine => {
      const e = newGame();
      build(e, { tubes: 2, gens: 2, memory: [DRUM], fans: withFan ? [[1, 3]] : [] });
      return e;
    };
    const hot = layout(false);
    const cool = layout(true);
    run(hot, 40);
    run(cool, 40);
    const tubeCell = (e: Engine): number => hwOf(e).temps[1 * hwOf(e).w + 1]!; // tube at (1,1), fan at (1,3)'s radius-1 reaches (1,2)
    expect(hwOf(cool).metrics.maxTempC).toBeLessThan(hwOf(hot).metrics.maxTempC);
    expect(tubeCell(cool)).toBeLessThan(tubeCell(hot));
    const w = hwOf(hot).w;
    expect(hwOf(cool).temps[2 * w + 1]!).toBeLessThan(hwOf(hot).temps[2 * w + 1]! - 1);
  });

  it('thermal shutdown triggers, takes the system offline, and it restarts after cooling', () => {
    const e = newGame();
    build(e, { tubes: 6, gens: 7, memory: [DRUM, DRUM] });
    hwOf(e).ambientC = 36; // a hot machine room
    e.dispatch({ type: 'hw/setProfile', profile: 'boost' });
    run(e, 120);
    const log = e.getState().eventLog;
    expect(log.some((ev) => ev.kind === 'hw/shutdown')).toBe(true);
    // go back to Eco and wait it out
    e.dispatch({ type: 'hw/setProfile', profile: 'eco' });
    if (!hwOf(e).offline) run(e, 60);
    run(e, 90);
    expect(hwOf(e).offline).toBe(false);
    expect(e.getState().eventLog.some((ev) => ev.kind === 'hw/restart')).toBe(true);
    expect(hwOf(e).metrics.usefulFlops).toBeGreaterThan(0);
  });

  it('while offline output is zero, limiting factor is thermal, and the timer runs', () => {
    const e = newGame();
    build(e, { tubes: 6, gens: 7, memory: [DRUM, DRUM] });
    hwOf(e).ambientC = 40;
    e.dispatch({ type: 'hw/setProfile', profile: 'boost' });
    for (let i = 0; i < 3000 && !hwOf(e).offline; i++) e.advance(100);
    const hw = hwOf(e);
    expect(hw.offline).toBe(true);
    expect(hw.shutdownTimer).toBeGreaterThan(8);
    expect(hw.metrics.usefulFlops).toBe(0);
    expect(hw.metrics.powerDemandW).toBe(0);
    expect(hw.metrics.limitingFactor).toBe('thermal');
    const timer = hw.shutdownTimer;
    run(e, 1);
    expect(hwOf(e).shutdownTimer).toBeCloseTo(timer - 1, 5);
  });

  it('with thermal protection off nothing shuts down but overheating costs compute', () => {
    const mk = (protection: boolean): Engine => {
      const e = newGame();
      build(e, { tubes: 6, gens: 7, memory: [DRUM, DRUM] });
      hwOf(e).ambientC = 40;
      e.dispatch({ type: 'hw/setProfile', profile: 'boost' });
      e.dispatch({ type: 'hw/setThermalProtection', enabled: protection });
      return e;
    };
    const e = mk(false);
    run(e, 200);
    const m = hwOf(e).metrics;
    expect(e.getState().eventLog.some((ev) => ev.kind === 'hw/shutdown')).toBe(false);
    expect(hwOf(e).offline).toBe(false);
    expect(m.maxTempC).toBeGreaterThan(HW_TUNING.thermal.shutdownC);
    expect(m.factors.thermal).toBeLessThan(HW_TUNING.thermal.shutdownFactor);
    expect(m.factors.thermal).toBeGreaterThan(0);
    expect(m.usefulFlops).toBeGreaterThan(0);
  });

  it('memory without power does not count', () => {
    const r = evaluateLayout([{ uid: 1, defId: TUBE, x: 0, y: 0, rot: 0 }, { uid: 2, defId: DRUM, x: 1, y: 0, rot: 0 }], { mode: 'balanced' }, defs, { memoryDemand: 2 }, 10);
    expect(r.final.usefulFlops).toBe(0); // no generator: nothing runs
    expect(r.final.limitingFactor).toBe('power');
  });

  it('interconnect falls with distance to memory and comes from the swappable Connectivity', () => {
    const near = evaluateLayout([{ uid: 1, defId: GEN, x: 0, y: 0, rot: 0 }, { uid: 2, defId: TUBE, x: 1, y: 0, rot: 0 }, { uid: 3, defId: DELAY, x: 2, y: 0, rot: 0 }], { mode: 'balanced' }, defs, {}, 5);
    const far = evaluateLayout([{ uid: 1, defId: GEN, x: 0, y: 0, rot: 0 }, { uid: 2, defId: TUBE, x: 1, y: 0, rot: 0 }, { uid: 3, defId: DELAY, x: 9, y: 0, rot: 0 }], { mode: 'balanced' }, defs, {}, 5);
    expect(far.final.factors.interconnect).toBeLessThan(near.final.factors.interconnect);
    const swapped: Connectivity = {
      prepare: () => {},
      powerSupplyFor: () => ({ pool: 0, supplyW: 1e9 }),
      dataDistance: () => 3,
    };
    const custom = evaluateLayout([{ uid: 1, defId: TUBE, x: 1, y: 0, rot: 0 }, { uid: 2, defId: DELAY, x: 9, y: 0, rot: 0 }], { mode: 'balanced' }, defs, {}, 5, { connectivity: swapped });
    expect(custom.final.factors.interconnect).toBeCloseTo(1 - 3 * HW_TUNING.interconnect.perCell, 10);
    expect(custom.final.factors.power).toBe(1);
  });

  it('footprint distance: adjacent = 1, gap grows it', () => {
    const m = (x: number, y: number, w = 1, h = 1) => ({ index: 0, uid: 0, defId: '', def: defs[0]!, stats: {}, x, y, w, h, rot: 0 });
    expect(footprintDistance(m(0, 0), m(1, 0))).toBe(1);
    expect(footprintDistance(m(0, 0), m(3, 2))).toBe(5);
    expect(footprintDistance(m(0, 0, 1, 2), m(1, 1))).toBe(1);
  });

  it('factor curves behave', () => {
    expect(thermalFactor(60, true)).toBe(1);
    expect(thermalFactor(100, true)).toBeCloseTo(0.6, 10);
    expect(thermalFactor(118, true)).toBeCloseTo(0.4, 10);
    expect(thermalFactor(140, true)).toBeCloseTo(0.4, 10);
    expect(thermalFactor(140, false)).toBeLessThan(0.4);
    expect(thermalFactor(400, false)).toBeCloseTo(HW_TUNING.thermal.unprotectedFloor, 10);
    expect(stabilityFactor(1, 1, 30)).toBe(1);
    expect(stabilityFactor(1.65, 0.9, 30)).toBeLessThan(0.5);
    expect(stabilityFactor(1.65, 1.3, 30)).toBeGreaterThan(stabilityFactor(1.65, 0.9, 30));
  });

  it('load input scales heat (idle machines run cooler)', () => {
    const e = newGame();
    build(e, { tubes: 3, gens: 4, memory: [DRUM] });
    const l = layoutOf(e);
    const busy = evaluateLayout(l, { mode: 'balanced' }, defs, { load: 1 }, 60).final;
    const idle = evaluateLayout(l, { mode: 'balanced' }, defs, { load: 0 }, 60).final;
    expect(idle.maxTempC).toBeLessThan(busy.maxTempC);
    expect(idle.usefulFlops).toBeCloseTo(busy.usefulFlops, 3);
  });
});

describe('evaluateLayout (what-if)', () => {
  it('leaves game state untouched and matches the live game', () => {
    const e = newGame();
    build(e, { tubes: 4, gens: 5, memory: [DRUM, DELAY], fans: [[4, 1]] });
    e.dispatch({ type: 'hw/setProfile', profile: 'boost' });
    setHardwareInputs(e.getState(), { memoryDemand: 5, load: 0.8 });
    const before = e.snapshot();
    const profile: OverclockProfile = { mode: 'boost' };
    const result = evaluateLayout(layoutOf(e), profile, defs, { memoryDemand: 5, load: 0.8 }, 60);
    expect(e.snapshot()).toBe(before);
    run(e, 60);
    const live = hwOf(e).metrics;
    expect(result.final.usefulFlops).toBeCloseTo(live.usefulFlops, 6);
    expect(result.final.theoreticalFlops).toBeCloseTo(live.theoreticalFlops, 6);
    expect(result.final.maxTempC).toBeCloseTo(live.maxTempC, 6);
    expect(result.final.limitingFactor).toBe(live.limitingFactor);
    expect(result.ticks).toBe(600);
    // averages cover the warm-up, so they sit between the first and the last step
    expect(result.average.maxTempC).toBeLessThan(result.final.maxTempC);
    expect(result.peakTempC).toBeGreaterThanOrEqual(result.final.maxTempC);
  });

  it('honours manual profiles and counts shutdowns', () => {
    const e = newGame();
    build(e, { tubes: 6, gens: 7, memory: [DRUM, DRUM] });
    const l = layoutOf(e);
    const manual = evaluateLayout(l, { mode: 'manual', manual: { freq: 1.1, volt: 1.05 } }, defs, {}, 20).final;
    expect(manual.freq).toBe(1.1);
    expect(manual.volt).toBe(1.05);
    const hot = evaluateLayout(l, { mode: 'boost' }, defs, {}, 200, { ambientC: 40 });
    expect(hot.shutdowns).toBeGreaterThan(0);
  });
});

describe('persistence', () => {
  it('state survives a JSON round trip and keeps simulating identically', () => {
    const a = newGame();
    build(a, { tubes: 3, gens: 4, memory: [DRUM], fans: [[4, 1]] });
    run(a, 10);
    const b = loadGame(a.snapshot(), testContent, [createHardwareSystem(defs)]);
    run(a, 10);
    run(b, 10);
    expect(b.snapshot()).toBe(a.snapshot());
  });
});

describe('performance', () => {
  it('24x16 grid costs well under 1 ms per tick', () => {
    const e = newGame({ grid: { w: 24, h: 16 } });
    for (let i = 0; i < 6; i++) put(e, GEN, 0, i);
    for (let y = 0; y < 8; y++) for (let x = 2; x < 8; x++) put(e, TUBE, x, y);
    for (let y = 0; y < 16; y += 2) put(e, DRUM, 10, y);
    for (let y = 0; y < 16; y++) put(e, FAN, 9, y);
    for (let x = 12; x < 22; x++) put(e, 'ch0-air-chiller', x, 15 - (x % 2), 0);
    expect(hwOf(e).modules.length).toBeGreaterThan(80);
    run(e, 5); // warm up the JIT and compile
    const ticks = 1000;
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) e.advance(100);
    const perTick = (performance.now() - t0) / ticks;
    console.log(`hardware physics: ${perTick.toFixed(3)} ms/tick (24x16, ${hwOf(e).modules.length} modules)`);
    expect(perTick).toBeLessThan(1);
  });
});
