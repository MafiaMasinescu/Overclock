import type { EraDef } from "./era";
import { DATACENTRE_ERA } from "./eras/datacentre";
import { MAINFRAME_ERA } from "./eras/mainframe";
import { PERSONAL_ERA } from "./eras/personal";
import { QUANTUM_ERA } from "./eras/quantum";
import { TRAINING_ERA } from "./eras/training";
import { TUBE_ERA } from "./eras/tube";

export const CONTENT_VERSION = "0.1.0";

export const BALANCE = {
  tickSec: 0.1,
  gridW: 24,
  gridH: 16,
  ambientC: 22,
  heatCoef: 0.0034, // °C per W per second on a tile
  ambientRecovery: 0.022, // per second
  diffusion: 0.03, // per second per neighbour
  roomHeatCoef: 0.00012, // °C per excess W per second
  roomRecovery: 0.02,
  roomMaxC: 48,
  latencyPerStepUs: 10,
  laborPerModule: 45,
  laborPerRoute: 8,
  energyPricePerKWh: 0.028,
  shutdownFee: 350,
  salvageRatio: 0.6,
  creditLimit: -4000,
  pulseCooldownSec: 30,
  pulseDurationSec: 4,
  taskSlots: 2,
  oc: {
    eco: { freq: 0.8, volt: 0.9 },
    balanced: { freq: 1.0, volt: 1.0 },
    boost: { freq: 1.25, volt: 1.1 },
    manualFreq: [0.65, 1.4] as const,
    manualVolt: [0.85, 1.2] as const,
  },
};

/** In the order they are played. */
export const ERAS: EraDef[] = [TUBE_ERA, MAINFRAME_ERA, PERSONAL_ERA, DATACENTRE_ERA, TRAINING_ERA, QUANTUM_ERA];
export const nextEra = (id: string): EraDef | undefined => ERAS[ERAS.findIndex((e) => e.id === id) + 1];
export const eraById = (id: string): EraDef => ERAS.find((e) => e.id === id) ?? ERAS[0];

const byId = <D extends { id: string }>(pick: (e: EraDef) => D[]): Record<string, D> => Object.fromEntries(ERAS.flatMap(pick).map((d) => [d.id, d]));
export const MODULE_MAP = byId((e) => e.modules);
export const TASK_MAP = byId((e) => e.tasks);
export const RESEARCH_MAP = byId((e) => e.research);
export const BENCHMARK_MAP = byId((e) => e.benchmarks);

export const ACHIEVEMENTS = [
  "first-light", "full-house", "hot-tubes", "cool-head", "overclocker", "architect", "twin-clusters", "peak", "sustained", "transistor", "deep-pockets", "pulse", "debugged", "on-the-wire", "never-waits", "splicer", "microprocessor", "own-machine", "chip-creep", "web", "nobody-noticed", "hot-swap", "attention", "in-step", "tight-valve", "quantum", "still-right", "in-tune", "fault-tolerant",
] as const;
