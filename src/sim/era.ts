import type { BenchmarkDef, GameState, ModuleCategory, ModuleDef, ResearchDef, Rotation, TaskDef, TelegramKind, ThermalLimits } from "./types";

/** Everything one era brings to the game. Ids are unique across eras. */
export interface EraDef {
  id: string;
  years: [first: number, last: number];
  yearSec: number; // how long a year lasts at 1x
  signature: "strain" | "feed"; // what wears the player's plan down: tubes that tire, or data that arrives late
  money: number; // fees, wages, credit and loans are multiplied by this
  budget: number; // cash at the start
  legacy: string[]; // free parts for passing the previous era's benchmarks with room to spare, in the order of those benchmarks
  heat: ThermalLimits; // the limits the heat map is drawn for
  wires: TelegramKind[]; // short offers that arrive
  snagOn: ModuleCategory; // the parts that need a quick hand now and then: a moth in the tubes, a slack tape
  modules: ModuleDef[];
  tasks: TaskDef[];
  research: ResearchDef[];
  benchmarks: BenchmarkDef[];
  capstone: string; // the project that ends the era
  firstTask: string; // the contract that opens it; nothing interrupts the player before it is delivered
  core: string[]; // the parts a first machine cannot do without
  starter: [defId: string, x: number, y: number, rot?: Rotation][]; // the machine of a player who skips the tutorial
  objectives: { id: string; done: (s: GameState) => boolean }[]; // in order; the header shows the first one still open
}
