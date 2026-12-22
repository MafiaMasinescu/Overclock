import { expect, it } from 'vitest';
import { createFullGame } from '../sim';
import type { Command } from '../sim/commands';
import type { BenchmarkState } from '../sim/systems/benchmark';
import type { HardwareState } from '../sim/systems/hardware';
import { readQuantumState } from '../sim/systems/quantum';
import { readTaskState } from '../sim/systems/tasks';
import { loadContent } from '.';

// One plausible floor plan per generation, played in the real simulation.
// Each row is bottom-aligned, side by side; "id*n" repeats a module.
const D = 'ch0-generator', R = 'ch0-regulated-supply', P = 'ch3-datacenter-pdu', F = 'ch3-raised-floor-cooling';
const L = 'ch5-direct-liquid-cooling', I = 'ch6-immersion-cryo', H = 'ch6-fusion-substation';
const QPU = ['ch7-superconducting-qpu', 'ch7-cryostat-dilution'];
const LOGICAL = [...QPU, 'ch7-logical-qpu', 'ch7-classical-control-rack', 'ch7-error-decoder'];
const BIG_HALL = ['ch6-hybrid-node*5 ch6-memory-cube*2', `${I}*4 ${H}`, `ch6-hybrid-node*3 ch6-memory-cube*2 ${H}`, `${I}*3 ${H}`];

const LAYOUTS: Record<string, { rows: string[]; quantum?: string[] }> = {
  'ch0-g1': { rows: ['ch0-tube-bank*2 ch0-williams-tube*2', `${D}*4 ch0-fan*2`] },
  'ch0-g2': { rows: ['ch0-tube-bank*3 ch0-control-unit ch0-delay-line*2 ch0-williams-tube*2', `${D}*7 ch0-air-chiller ${D}*2`] },
  'ch0-g3': { rows: ['ch0-tube-bank*3 ch0-core-memory*3', `${R}*2 ${D} ch0-air-chiller ${R}`] },
  'ch0-g4': { rows: ['ch0-transistor-prototype*4 ch0-tube-bank*2 ch0-core-memory*3', `${R}*2 ch0-air-chiller ${R} ch0-fan*2 ${R}`] },
  'ch1-g1': { rows: ['ch1-planar-transistor-bank*3 ch1-core-memory-frame', `ch0-air-chiller ${R}*2`] },
  'ch1-g2': { rows: ['ch1-ssi-logic-card*4 ch1-core-memory-frame', `ch0-air-chiller*2 ${R}*3`, 'ch1-disk-pack-drive'] },
  'ch1-g3': { rows: ['ch1-msi-ttl-slice*4 ch1-core-expansion-frame', `ch0-air-chiller*2 ${R}*3`] },
  'ch1-g4': { rows: ['ch1-mos-logic-array*4 ch1-core-expansion-frame', `ch0-air-chiller*2 ${R}*4`] },
  'ch2-g1': { rows: ['ch2-eight-bit-cpu*4 ch2-dram-1k*2', `ch0-air-chiller ${R}`] },
  'ch2-g2': { rows: ['ch2-personal-computer*2 ch2-sixteen-bit-cpu*4 ch2-dram-64k', `ch0-air-chiller*2 ${R}*3`] },
  'ch2-g3': { rows: ['ch2-vector-coprocessor*3 ch2-dram-64k*2 ch2-cache-board', `ch0-air-chiller*2 ${R}*3`] },
  'ch2-g4': { rows: ['ch2-thirty-two-bit-cpu*4 ch2-workstation ch2-dram-64k*2', `ch0-air-chiller*2 ${R}*4`] },
  'ch2-g5': { rows: ['ch2-risc-processor*6 ch2-cache-board*2 ch2-dram-64k*2 ch2-workstation ch2-ethernet-adapter', `ch0-air-chiller*2 ${R}*5`] },
  'ch3-g1': { rows: ['ch3-out-of-order-cpu*6 ch3-l1-cache*2 ch3-sdram-bank*2', `ch0-air-chiller*4 ${R}*4`, `ch0-air-chiller*2 ${R}*3`] },
  'ch3-g2': { rows: ['ch3-rack-server*3 ch3-out-of-order-cpu*2 ch3-ddr-bank*2', `${F}*2 ${R}*6`] },
  'ch3-g3': { rows: ['ch3-beowulf-node*5 ch3-ddr-bank*2', `${F}*4 ${R}*3`, `${R}*6`] },
  'ch3-g4': { rows: ['ch3-beowulf-node*3 ch3-virtualization-host*2 ch3-ddr-bank*2', `${F}*4 ${P}*4`, `${P}*3`] },
  'ch4-g1': { rows: ['ch4-multicore-cpu*6 ch4-memory-controller*2', `${F}*5 ${P}*3`, `${F}*2 ${P}*5`] },
  'ch4-g2': { rows: ['ch4-gpu-compute*3 ch4-multicore-cpu*4 ch4-memory-controller', `${F}*7`, `${P}*7`] },
  'ch4-g3': { rows: ['ch4-gpu-compute*3 ch4-multicore-cpu*4', 'ch4-free-cooling*6', 'ch4-memory-controller*2 ch4-thread-scheduler ch4-campus-pdu*3'] },
  'ch4-g4': { rows: ['ch4-deep-learning-accelerator*3 ch4-multicore-cpu*4', 'ch4-free-cooling*7', 'ch4-gpu-compute*2 ch4-multicore-cpu*2 ch4-memory-controller', 'ch4-free-cooling*4 ch4-campus-grid'] },
  'ch5-g1': { rows: ['ch5-ai-gpu-node*4 ch5-hbm-stack*4 ch5-host-cpu', 'ch4-free-cooling*4 ch4-campus-grid'] },
  'ch5-g2': { rows: ['ch5-ai-gpu-node*4 ch5-hbm3-stack*4 ch5-host-cpu ch5-fabric-switch', `${L}*7`, 'ch4-campus-grid'] },
  'ch5-g3': { rows: ['ch5-chiplet-accelerator*4 ch5-hbm3-stack*4 ch5-host-cpu ch5-fabric-switch', `${L}*7`, 'ch5-campus-substation'] },
  'ch5-g4': { rows: ['ch5-chiplet-accelerator*4 ch5-hbm3-stack*4 ch5-host-cpu ch5-advanced-package', `${L}*7`, 'ch5-grid-dispatch*2 ch5-cluster-fabric'] },
  'ch6-g1': { rows: ['ch6-foton-gpu*2 ch6-3d-stack', `${L}*3 ch5-grid-dispatch`] },
  'ch6-g2': { rows: ['ch6-foton-gpu*2 ch6-3d-stack*2', `${L}*4 ch5-grid-dispatch`] },
  'ch6-g3': { rows: ['ch6-foton-gpu*3 ch6-3d-stack*2 ch6-memory-cube', `${L}*5 ${H}`] },
  'ch6-g4': { rows: ['ch6-foton-gpu*3 ch6-3d-cim-stack*2 ch6-memory-cube ch6-global-orchestrator', `${I}*4 ${H}`] },
  'ch6-g5': { rows: ['ch6-hybrid-node*3 ch6-3d-cim-stack ch6-memory-cube', `${I}*4 ${H}`] },
  'ch7-g1': { rows: ['ch6-hybrid-node*3 ch6-memory-cube*2', `${I}*4 ${H}`, H], quantum: [...QPU, 'ch7-classical-control-rack', 'ch7-coherence-monitor'] },
  'ch7-g2': { rows: ['ch6-hybrid-node*4 ch6-memory-cube*2', `${I}*4 ${H}`, H], quantum: [...LOGICAL, 'ch7-syndrome-buffer'] },
  'ch7-g3': { rows: BIG_HALL, quantum: [...LOGICAL, 'ch7-hybrid-scheduler', 'ch7-quantum-rack'] },
  'ch7-g4': { rows: BIG_HALL, quantum: [...LOGICAL, 'ch7-hybrid-scheduler', 'ch7-thermal-recovery-plant'] },
  epilog: { rows: BIG_HALL, quantum: ['ch7-reversible-logic', 'ch7-classical-control-rack', 'ch7-thermal-recovery-plant'] },
};
// The tutorial generation is paced by reading and building, not by income.
const NO_LOWER_BOUND = ['ch0-g1'];

const content = loadContent();
const mods = new Map(content.modules!.map((def) => [def.id, def]));
const research = new Map(content.research!.map((def) => [def.id, def]));
const goals = content.eras.map((era) => content.goals!.find((goal) => goal.eraId === era.id)!);
const parse = (rows: string[]) => rows.map((row) => row.split(' ').flatMap((entry) => {
  const [id, count] = entry.split('*');
  return Array<string>(Number(count ?? 1)).fill(id!);
}));

/** Research the campaign needs in this generation on top of earlier ones. */
function researchPath(index: number) {
  const done = new Set<string>();
  const add = (id: string | undefined, into: Set<string>) => {
    if (!id || done.has(id) || into.has(id)) return;
    into.add(id);
    research.get(id)!.prerequisites.forEach((next) => add(next, into));
  };
  for (const goal of goals.slice(0, index)) [...goal?.research ?? [], goal?.anyResearch?.[0]].forEach((id) => add(id, done));
  const path = new Set<string>();
  [...goals[index]?.research ?? [], goals[index]?.anyResearch?.[0]].forEach((id) => add(id, path));
  const defs = [...path].map((id) => research.get(id)!);
  return { cash: defs.reduce((sum, def) => sum + def.costCash, 0), sec: defs.reduce((sum, def) => sum + def.timeSec, 0) };
}

function setup(eraId: string) {
  const game = createFullGame(1, content);
  const send = (cmd: Command) => expect(game.dispatch(cmd), JSON.stringify(cmd)).toEqual({ ok: true });
  send({ type: 'dev/enable' });
  send({ type: 'dev/jumpToEra', eraId });
  // Quantum research needs a qubit technology first; these are refused before Chapter 7.
  game.dispatch({ type: 'dev/completeResearch', id: 'ch7-qubit-charter' });
  game.dispatch({ type: 'quantum/chooseTechnology', technology: 'superconducting' });
  game.dispatch({ type: 'dev/completeResearch', id: 'ch7-superconducting-circuits' });
  send({ type: 'dev/completeResearch', id: 'all' });
  game.dispatch({ type: 'ch6/choosePrimary', architecture: 'photonics' });
  game.dispatch({ type: 'quantum/setCodeDistance', distance: 3 }); // unlocks with error correction, in G2

  const { rows, quantum = [] } = LAYOUTS[eraId]!;
  const hardware = () => game.getState().systems.hardware as HardwareState;
  send({ type: 'dev/infiniteMoney', enabled: true });
  let y = 0;
  for (const row of parse(rows)) {
    const height = Math.max(...row.map((id) => mods.get(id)!.size.h));
    while (y + height > (hardware()?.h ?? 10)) send({ type: 'ch3/expandFacility' });
    let x = 0;
    for (const defId of row) {
      const { size } = mods.get(defId)!;
      // Skip over the distribution unit that a facility expansion places by itself.
      while (!game.dispatch({ type: 'hw/place', defId, x, y: y + height - size.h }).ok) expect(x++).toBeLessThan(16);
      x += size.w;
    }
    y += height;
  }
  for (const defId of quantum) {
    const placed = Array.from({ length: 96 }, (_, i) => i)
      .some((i) => game.dispatch({ type: 'quantum/place', defId, x: i % 12, y: Math.floor(i / 12) }).ok);
    expect(placed, defId).toBe(true);
  }
  // Auto-routing serves compute; cable every other consumer to a supply or a processor too.
  send({ type: 'net/autoRouteAll' });
  const modules = hardware().modules.map((m) => ({ uid: m.uid, def: mods.get(m.defId)! }));
  for (const net of ['power', 'data'] as const) {
    const targets = modules.filter(({ def }) => net === 'power' ? def.stats.powerSupply : def.stats.compute);
    for (const from of modules) {
      targets.some((to) => to !== from && from.def.ports[net].some((a) => ['n', 'e', 's', 'w'].some((b) => game.dispatch({
        type: 'net/autoRoute', net, from: { uid: from.uid, side: a }, to: { uid: to.uid, side: b },
      }).ok)));
    }
  }
  send({ type: 'dev/infiniteMoney', enabled: false });
  return { game, send, hardware };
}

it.each(Object.keys(LAYOUTS))('%s: its layout certifies the goal, finishes contracts and keeps the pace', (eraId) => {
  const index = content.eras.findIndex(({ id }) => id === eraId);
  const { game, send, hardware } = setup(eraId);

  for (const benchmark of goals[index]?.benchmarks ?? []) {
    send({ type: 'bench/start', id: benchmark.id });
    for (let sec = 0; sec <= benchmark.durationSec; sec++) game.advance(1000);
    expect((game.getState().systems.benchmark as BenchmarkState).certified).toContain(benchmark.id);
  }

  // Run two offered contracts one after the other, preferring the civil ones new to this generation.
  const task = (id: string) => content.tasks!.find((def) => def.id === id)!;
  let running: string | undefined;
  let started = 0, busy = 0, paidSec = 0, pay = 0, onTime = 0, finished = 0;
  game.advance(100);
  for (let sec = 0; finished < 2 && sec < 1500; sec++) {
    const state = readTaskState(game.getState())!;
    if (running && !state.active.some(({ taskId }) => taskId === running)) {
      const { pay: earned, deadlineSec } = task(running);
      finished++;
      busy += sec - started;
      if (earned > 0) { pay += earned; paidSec += sec - started; }
      if (deadlineSec === null || sec - started <= deadlineSec) onTime++;
      running = undefined;
    }
    if (!running && finished < 2) {
      const offers = state.offers.map(({ taskId }) => task(taskId));
      const civil = offers.filter((t) => !t.military && t.pay > 0);
      const offer = civil.find((t) => t.eraRange.from === eraId && t.kind !== 'experiment') ?? (sec > 60 ? [...civil, ...offers].find((t) => t.kind !== 'experiment') : undefined);
      if (offer && game.dispatch({ type: 'task/accept', taskId: offer.id }).ok) {
        running = offer.id;
        started = sec;
      }
    }
    game.advance(1000);
  }
  expect(onTime).toBe(2);

  const units = [...hardware().modules, ...readQuantumState(game.getState())?.grid.modules ?? []];
  const upkeep = units.reduce((sum, m) => sum + mods.get(m.defId)!.upkeepPerMin, 0) / 60;
  const owned = index > 0 ? Object.values(LAYOUTS)[index - 1]! : { rows: [] };
  const had = [...parse(owned.rows).flat(), ...owned.quantum ?? []];
  const { rows, quantum = [] } = LAYOUTS[eraId]!;
  // Only modules the previous generation's hall did not already hold are bought again.
  const spend = [...parse(rows).flat(), ...quantum].reduce((sum, id) => {
    const kept = had.indexOf(id);
    if (kept < 0) return sum + mods.get(id)!.cost;
    had.splice(kept, 1);
    return sum;
  }, 0);
  const path = researchPath(index);
  const savedBefore = goals.slice(0, index).reverse().find((goal) => goal?.minCash)?.minCash ?? 0;
  const need = spend + path.cash + Math.max(0, (goals[index]?.minCash ?? 0) - savedBefore);
  const net = pay / paidSec - upkeep;
  expect(net).toBeGreaterThan(0);
  const benchSec = (goals[index]?.benchmarks ?? []).reduce((sum, b) => sum + b.durationSec, 0);
  const pace = (Math.max(need / net, path.sec, busy) + benchSec) / 60 / content.eras[index]!.targetMinutes;
  if (!NO_LOWER_BOUND.includes(eraId)) expect(pace).toBeGreaterThanOrEqual(0.5);
  expect(pace).toBeLessThanOrEqual(1.5);
});
