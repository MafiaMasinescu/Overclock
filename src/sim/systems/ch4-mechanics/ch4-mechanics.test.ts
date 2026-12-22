import { expect, it } from 'vitest';
import { CONTENT } from '../../../content';
import type { Command } from '../../commands';
import { loadGame, type Engine } from '../../engine';
import { createFullGame, createFullGameSystems } from '../../full-game';
import type { BenchmarkState } from '../benchmark';
import { readEconomyState } from '../economy';
import { doneWork, readTaskState } from '../tasks';
import { hardware, readChapter } from './state';

const THREADS = 'ch4-thread-benchmark';
const CLIMATE = 'ch4-climate-parallel';
const GPU = 'ch4-gpu-medical-imaging';
const SSD = 'ch4-hospital-archive';
const MOBILE = 'ch4-mobile-health';
const CLOUD = 'ch4-cloud-billing';
const MAPREDUCE = 'ch4-social-analytics';
const VIDEO = 'ch4-video-edge-service';
const TRAIN = 'ch4-deep-learning-research';
const CARBON = 'ch4-carbon-response';
const MINING = 'ch4-mining-volatility';

function send(game: Engine, cmd: Command): void {
  expect(game.dispatch(cmd), JSON.stringify(cmd)).toEqual({ ok: true });
}

function setup(generation: number, ...tasks: string[]): Engine {
  const game = createFullGame(7, { ...CONTENT, tasks: CONTENT.tasks.filter(({ id }) => tasks.includes(id)) });
  send(game, { type: 'dev/enable' });
  send(game, { type: 'dev/jumpToEra', eraId: `ch4-g${generation}` });
  send(game, { type: 'dev/unlockAll' });
  send(game, { type: 'dev/freezeHeat', enabled: true });
  return game;
}

function research(game: Engine, id: string): void {
  send(game, { type: 'dev/completeResearch', id: `ch4-${id}` });
}

const policy = (feature: string): Command => ({ type: 'ch4/setPolicy', feature, enabled: true });
const cloudMode = (mode: string): Command => ({ type: 'ch4/setCloudMode', mode });

function place(game: Engine, model: string, x: number, y: number): number {
  send(game, { type: 'hw/place', defId: `ch4-${model}`, x, y });
  return hardware(game.getState()).modules.at(-1)!.uid;
}

function rack(game: Engine, model = 'multicore-cpu', x = 0): number {
  const supply = place(game, 'campus-pdu', x, 2);
  place(game, model, x, 0);
  return supply;
}

function active(game: Engine, taskId: string) {
  return readTaskState(game.getState())!.active.find((task) => task.taskId === taskId)!;
}

function useStage(game: Engine, task: string, stage: string): void {
  // Start measurements in the named stage to isolate hardware and dispatch choices.
  const a = active(game, task);
  a.stageIndex = a.stages.findIndex(({ id }) => id === stage);
  a.stageProgress = 0;
}

function accept(game: Engine, taskId: string, stage?: string): void {
  game.advance(100);
  send(game, { type: 'task/accept', taskId });
  if (stage) useStage(game, taskId, stage);
  game.advance(100);
}

function rate(game: Engine, taskId: string): number {
  const before = doneWork(active(game, taskId));
  game.advance(100);
  return (doneWork(active(game, taskId)) - before) * 10;
}

function thermalTest(game: Engine): void {
  send(game, { type: 'dev/freezeHeat', enabled: false });
  send(game, { type: 'dev/disableBreakdowns', enabled: true });
  game.advance(100);
}

function chamber(game: Engine, temperature: number): number {
  const hw = hardware(game.getState());
  hw.temps.fill(temperature);
  hw.metrics.maxTempC = temperature;
  game.advance(100);
  return hw.temps[0]!;
}

it('multicore-scaling uses spare cores on parallel work', () => {
  const game = setup(1, THREADS);
  rack(game);
  accept(game, THREADS);
  const singleCore = rate(game, THREADS);
  research(game, 'multicore-scheduling');
  expect(rate(game, THREADS)).toBeGreaterThan(singleCore * 1.5);
});

it('workload-suite runs two profiles and certifies the hardware', () => {
  const game = setup(1);
  for (const x of [0, 2, 4]) rack(game, 'multicore-cpu', x);
  const start = { type: 'bench/start', id: 'ch4-workload-suite' } as const;
  expect(game.dispatch(start).ok).toBe(false); // Earlier chapters can already grant the shared feature ID.
  research(game, 'multicore-scheduling');
  send(game, start);
  game.advance(15_100);
  expect((game.getState().systems.benchmark as BenchmarkState).certified).toContain(start.id);
});

it('serial-fraction exposes stage profiles that distinguish serial from parallel work', () => {
  const game = setup(1, CLIMATE);
  const profile = { type: 'ch4/profileTask', taskId: CLIMATE } as const;
  expect(game.dispatch(profile).ok).toBe(false);
  research(game, 'serial-fraction');
  send(game, profile);
  const stages = readChapter(JSON.parse(game.snapshot()))!.profile!.stages;
  const solve = stages.find(({ id }) => id === 'solve')!;
  const validate = stages.find(({ id }) => id === 'validate')!;
  expect(solve.serialFraction).toBeLessThan(validate.serialFraction);
  expect(solve.fourCoreSpeedup).toBeGreaterThan(validate.fourCoreSpeedup);
});

it('thermal-frequency-governor trades hot boost output for lower demand', () => {
  const game = setup(1);
  rack(game);
  thermalTest(game);
  send(game, { type: 'hw/setProfile', profile: 'boost' });
  const enable = policy('thermal-frequency-governor');
  expect(game.dispatch(enable).ok).toBe(false);
  const hot = chamber(game, 73);
  const watts = hardware(game.getState()).metrics.powerDemandW;
  research(game, 'power-wall-governor');
  send(game, enable);
  expect(chamber(game, 73)).toBeLessThan(hot);
  expect(hardware(game.getState()).metrics.powerDemandW).toBeLessThan(watts);
});

it('gpgpu-workloads offloads kernels only over a usable data link', () => {
  const game = setup(2, GPU);
  rack(game);
  place(game, 'campus-pdu', 2, 2);
  const gpu = place(game, 'gpu-compute', 2, 0);
  accept(game, GPU, 'kernels');
  const cpu = rate(game, GPU);
  const general = hardware(game.getState()).metrics.usefulFlops;
  research(game, 'gpu-compute');
  expect(rate(game, GPU)).toBeGreaterThan(cpu);
  expect(hardware(game.getState()).metrics.usefulFlops).toBe(general);
  send(game, { type: 'hw/remove', uid: gpu });
  rack(game, 'gpu-compute', 6);
  expect(rate(game, GPU)).toBeCloseTo(cpu, 5);
});

it('flash-storage improves indexing with connected SSDs and accumulates write wear', () => {
  const game = setup(2, SSD);
  rack(game);
  place(game, 'campus-pdu', 2, 1);
  const disk = place(game, 'ssd-array', 2, 0);
  accept(game, SSD, 'index');
  const diskless = rate(game, SSD);
  expect(readChapter(game.getState())?.flashWrites[disk]).toBeUndefined();
  research(game, 'solid-state-storage');
  expect(rate(game, SSD)).toBeGreaterThan(diskless);
  expect(readChapter(game.getState())!.flashWrites[disk]).toBeGreaterThan(0);
});

it('mobile-clients use efficient edge compute only with a gateway', () => {
  const game = setup(2, MOBILE);
  rack(game);
  place(game, 'campus-pdu', 3, 1);
  place(game, 'arm-soc', 3, 0);
  place(game, 'campus-pdu', 2, 2);
  const gateway = place(game, 'mobile-gateway', 2, 0);
  accept(game, MOBILE, 'collect');
  const unoptimized = rate(game, MOBILE);
  research(game, 'mobile-services');
  expect(rate(game, MOBILE)).toBeGreaterThan(unoptimized);
  send(game, { type: 'hw/remove', uid: gateway });
  expect(rate(game, MOBILE)).toBeLessThan(unoptimized);
});

it('elastic-cloud spans spare hosts instead of pinning to a single replica', () => {
  const game = setup(3, CLOUD, VIDEO);
  rack(game, 'cloud-host');
  rack(game, 'cloud-host', 2);
  accept(game, CLOUD, 'migrate');
  const dedicated = rate(game, CLOUD);
  expect(game.dispatch(cloudMode('elastic')).ok).toBe(false);
  research(game, 'cloud-virtualization');
  send(game, cloudMode('elastic'));
  expect(rate(game, CLOUD)).toBeGreaterThan(dedicated);
  accept(game, VIDEO);
  const contended = rate(game, CLOUD);
  send(game, cloudMode('dedicated'));
  expect(rate(game, CLOUD)).toBeGreaterThan(contended);
});

it('container-isolation consolidates services with shared-kernel heat risk', () => {
  const game = setup(3, CLOUD, VIDEO);
  rack(game, 'container-host');
  accept(game, CLOUD, 'migrate');
  accept(game, VIDEO);
  const dedicated = rate(game, CLOUD);
  expect(game.dispatch(cloudMode('containers')).ok).toBe(false);
  research(game, 'cloud-virtualization');
  research(game, 'containers');
  send(game, cloudMode('containers'));
  expect(rate(game, CLOUD)).toBeGreaterThan(dedicated);
  thermalTest(game);
  chamber(game, 82);
  const sharedFault = rate(game, CLOUD);
  send(game, cloudMode('dedicated'));
  expect(rate(game, CLOUD)).toBeGreaterThan(sharedFault);
});

it('mapreduce trades faster map partitions for bandwidth-limited shuffle', () => {
  const game = setup(3, MAPREDUCE);
  rack(game);
  rack(game, 'mapreduce-pool', 2);
  accept(game, MAPREDUCE, 'map');
  const localMap = rate(game, MAPREDUCE);
  const dispatch = policy('mapreduce');
  expect(game.dispatch(dispatch).ok).toBe(false);
  research(game, 'mapreduce');
  send(game, dispatch);
  expect(rate(game, MAPREDUCE)).toBeGreaterThan(localMap);
  useStage(game, MAPREDUCE, 'shuffle');
  const shuffle = rate(game, MAPREDUCE);
  send(game, { ...dispatch, enabled: false });
  expect(rate(game, MAPREDUCE)).toBeGreaterThan(shuffle);
});

it('site-portfolio commissions a cold power island for cash and adds network latency', () => {
  const game = setup(3, VIDEO);
  const supply = rack(game, 'social-frontends');
  rack(game, 'free-cooling', 2);
  accept(game, VIDEO);
  const local = rate(game, VIDEO);
  const commission = { type: 'ch4/commissionSite', uid: supply } as const;
  expect(game.dispatch(commission).ok).toBe(false);
  thermalTest(game);
  const localTemp = chamber(game, 73);
  research(game, 'campus-grid');
  const cash = game.getState().resources.cash;
  send(game, commission);
  expect(game.getState().resources.cash).toBeLessThan(cash);
  expect(rate(game, VIDEO)).toBeLessThan(local);
  expect(chamber(game, 73)).toBeLessThan(localTemp);
  send(game, { type: 'task/hold', taskId: VIDEO });
  const saved = loadGame(game.snapshot(), CONTENT, createFullGameSystems(CONTENT));
  saved.advance(100);
  expect(readChapter(saved.getState())!.coldSites).toContain(supply);
});

it('aisle-containment cools a filled aisle better than an aisle with bypass gaps', () => {
  const game = setup(3);
  rack(game);
  rack(game, 'hot-cold-aisle', 2);
  const other = place(game, 'multicore-cpu', 4, 0);
  place(game, 'campus-pdu', 4, 2);
  thermalTest(game);
  const before = chamber(game, 73);
  research(game, 'aisle-containment');
  expect(chamber(game, 73)).toBeLessThan(before);
  send(game, { type: 'hw/remove', uid: other });
  expect(chamber(game, 73)).toBeCloseTo(before, 7);
});

it('ambient-free-cooling is useful in cool air and derates in hot air', () => {
  const game = setup(3);
  rack(game);
  rack(game, 'free-cooling', 2);
  thermalTest(game);
  const locked = chamber(game, 73);
  research(game, 'free-cooling');
  expect(chamber(game, 73)).toBeCloseTo(locked, 7);
  game.advance(30_000);
  expect(chamber(game, 73)).toBeLessThan(locked);
});

it('pue-telemetry measures the facility overhead relative to IT demand', () => {
  const game = setup(3);
  rack(game);
  game.advance(100);
  expect(readChapter(game.getState())?.pue).toBeUndefined();
  research(game, 'pue-telemetry');
  game.advance(100);
  const before = readChapter(game.getState())!.pue!;
  rack(game, 'free-cooling', 2);
  game.advance(100);
  const after = readChapter(game.getState())!.pue!;
  expect(after.itW).toBe(before.itW);
  expect(after.ratio).toBeGreaterThan(before.ratio!);
});

it('dynamic-placement pays dispatch overhead to move work off a hot first host', () => {
  const game = setup(3, CLOUD);
  rack(game, 'cloud-host');
  rack(game, 'cloud-host', 2);
  accept(game, CLOUD, 'migrate');
  const normal = rate(game, CLOUD);
  const dispatch = policy('dynamic-placement');
  expect(game.dispatch(dispatch).ok).toBe(false);
  research(game, 'dynamic-placement');
  send(game, dispatch);
  expect(rate(game, CLOUD)).toBeLessThan(normal);
  thermalTest(game);
  const hw = hardware(game.getState());
  for (const cell of [0, 1, hw.w, hw.w + 1]) hw.temps[cell] = 106;
  const migrated = rate(game, CLOUD);
  send(game, { ...dispatch, enabled: false });
  expect(rate(game, CLOUD)).toBeLessThan(migrated);
});

it('dvfs cuts watts on light loads and restores the requested frequency for heavy stages', () => {
  const game = setup(3, CLOUD);
  rack(game, 'cloud-host');
  accept(game, CLOUD, 'inventory');
  const watts = hardware(game.getState()).metrics.powerDemandW;
  const dispatch = policy('dvfs');
  expect(game.dispatch(dispatch).ok).toBe(false);
  research(game, 'dvfs');
  send(game, dispatch);
  game.advance(100);
  const light = hardware(game.getState()).metrics.powerDemandW;
  expect(light).toBeLessThan(watts);
  useStage(game, CLOUD, 'migrate');
  game.advance(100);
  expect(hardware(game.getState()).metrics.powerDemandW).toBeGreaterThan(light);
});

it('deep-learning-workloads dispatch dense training to a connected accelerator', () => {
  const game = setup(4, TRAIN);
  rack(game, 'cloud-host');
  rack(game, 'deep-learning-accelerator', 2);
  accept(game, TRAIN, 'train');
  const cpu = rate(game, TRAIN);
  research(game, 'deep-learning');
  expect(rate(game, TRAIN)).toBeGreaterThan(cpu);
});

it('fpga-workloads speed up a fixed pipeline and exclude the mining branch', () => {
  const game = setup(4, CARBON);
  rack(game, 'cloud-host');
  place(game, 'campus-pdu', 2, 1);
  place(game, 'fpga-service', 2, 0);
  accept(game, CARBON, 'shift');
  const cpu = rate(game, CARBON);
  research(game, 'fpga-acceleration');
  expect(rate(game, CARBON)).toBeGreaterThan(cpu);
  expect(game.dispatch({ type: 'research/start', id: 'ch4-crypto-pool' })).toMatchObject({
    ok: false, error: expect.stringContaining('ch4-specialist'),
  });
  expect(game.dispatch({ type: 'dev/completeResearch', id: 'ch4-crypto-pool' }).ok).toBe(false);
});

it('carbon-aware-scheduling defers flexible work through the expensive window', () => {
  const game = setup(4, CARBON);
  rack(game, 'cloud-host');
  accept(game, CARBON, 'shift');
  const progress = rate(game, CARBON);
  const busyW = hardware(game.getState()).metrics.powerDemandW;
  const dispatch = policy('carbon-aware-scheduling');
  expect(game.dispatch(dispatch).ok).toBe(false);
  research(game, 'energy-aware-scheduler');
  send(game, dispatch);
  expect(progress).toBeGreaterThan(0);
  expect(rate(game, CARBON)).toBe(0);
  const waitingW = hardware(game.getState()).metrics.powerDemandW;
  expect(waitingW).toBeLessThan(busyW / 2);
  const peak = readEconomyState(game.getState())!.energyPricePerKwh;
  game.advance(30_000);
  expect(rate(game, CARBON)).toBeGreaterThan(0);
  expect(hardware(game.getState()).metrics.powerDemandW).toBeGreaterThan(waitingW * 2);
  expect(readEconomyState(game.getState())!.energyPricePerKwh).toBeLessThan(peak);
});

it('crypto-mining-market opens the pool and pays different prices by contract window', () => {
  function quote(wait: number) {
    const game = setup(4, MINING);
    game.advance(100);
    expect(game.dispatch({ type: 'task/accept', taskId: MINING }).ok).toBe(false);
    expect(readChapter(game.getState())?.miningQuote).toBeUndefined();
    research(game, 'crypto-pool');
    game.advance(wait);
    send(game, { type: 'task/accept', taskId: MINING });
    expect(active(game, MINING).marketFactor).toBe(readChapter(game.getState())!.miningQuote);
    const cash = game.getState().resources.cash;
    send(game, { type: 'dev/completeTask', id: MINING });
    return game.getState().resources.cash - cash;
  }
  expect(quote(30_000)).toBeLessThan(quote(25_000));
});

it('a Chapter 4 dev jump lets more cores beat more clock speed on the scaling experiment', () => {
  function run(profile: string, secondCpu: boolean) {
    const game = setup(1, THREADS);
    research(game, 'multicore-scheduling');
    rack(game);
    if (secondCpu) rack(game, 'multicore-cpu', 2);
    send(game, { type: 'hw/setProfile', profile });
    accept(game, THREADS);
    game.advance(5_000);
    return doneWork(active(game, THREADS));
  }
  expect(run('balanced', true)).toBeGreaterThan(run('boost', false) * 1.5);
});
