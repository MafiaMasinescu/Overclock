import type { BenchmarkDef, GameState, ModuleDef, ResearchDef, Rotation, TaskDef } from "./types";

/** Everything one era brings to the game. Ids are unique across eras. */
export interface EraDef {
  id: string;
  years: [first: number, last: number];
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
