import { expect, it } from 'vitest';
import { loadContent } from '.';
import { createPlayer } from './balance-player';

// One plausible floor plan per generation, bought step by step in the real simulation.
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
const player = createPlayer(content, LAYOUTS);
// `npm test` plays two short samples; run `npm run test:pacing` (all 35, one minute) after changing content numbers.
const eras = import.meta.env.MODE === 'pacing' ? Object.keys(LAYOUTS) : ['ch0-g2', 'ch6-g1'];

it.each(eras)('%s: a player arriving from the previous generation meets its goal on pace', (eraId) => {
  const target = content.eras.find(({ id }) => id === eraId)!.targetMinutes;
  const { advanced, minutes, status } = player.play(eraId, target * 60 * 1.5);
  expect(advanced, JSON.stringify(status)).toBe(true);
  if (!NO_LOWER_BOUND.includes(eraId)) expect(minutes / target).toBeGreaterThanOrEqual(0.5);
});
