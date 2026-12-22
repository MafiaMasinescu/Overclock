import type { ResearchDef } from '../../../content/schema';
import type { GameState } from '../../state';
import type { HardwareState, PlacedModule } from '../hardware';
import type { Cable } from '../network';
import { readResearchState } from '../research';

export const CH2_SYSTEM_ID = 'ch2-mechanics';
export const ISA_GROUP = 'ch2-isa';
const ISA_RESEARCH = ['ch2-risc-specialization', 'ch2-cisc-specialization'];

export interface Blueprint {
  name: string;
  grid: { w: number; h: number };
  profile: HardwareState['profile'];
  manual: HardwareState['manual'];
  thermalProtection: boolean;
  modules: PlacedModule[];
  cables: Cable[];
}

export type Funding =
  | { kind: 'external-investment'; dueAt: number; installments: number }
  | { kind: 'ipo'; dueAt: number; baselineReputation: number };

export interface Ch2State {
  isaEmulation: boolean;
  packetRouting: boolean;
  virtualMemory: boolean;
  funding: Funding | null;
  blueprints: Blueprint[];
}

export function readCh2State(state: GameState): Readonly<Ch2State> | undefined {
  return state.systems[CH2_SYSTEM_ID] as Ch2State | undefined;
}

export function ensureCh2State(state: GameState): Ch2State {
  return (state.systems[CH2_SYSTEM_ID] ??= {
    isaEmulation: false, packetRouting: false, virtualMemory: false, funding: null, blueprints: [],
  }) as Ch2State;
}

export function selectedIsa(state: GameState): string | undefined {
  return readResearchState(state).completed.find((id) => ISA_RESEARCH.includes(id));
}

/** Dev jumps preserve the chosen branch if present, or select the first eligible branch in catalog order. */
export function selectDevResearch(state: GameState, defs: readonly ResearchDef[], replacing: boolean,
  group = ISA_GROUP, branchIds: readonly string[] = ISA_RESEARCH): readonly ResearchDef[] {
  const rs = readResearchState(state);
  const taken = rs.completed.find((id) => branchIds.includes(id));
  const chosen = replacing && !defs.some(({ id }) => id === taken)
    ? defs.find(({ exclusiveGroup }) => exclusiveGroup === group)?.id
    : taken ?? defs.find(({ exclusiveGroup }) => exclusiveGroup === group)?.id;
  const active = replacing ? undefined : rs.active.find(({ id }) => branchIds.includes(id))?.id;
  return defs.filter(({ id, exclusiveGroup }) => exclusiveGroup !== group || id === (active ?? chosen))
    .filter(({ id }) => id !== 'ch2-compiler-optimization' || (active ?? chosen) !== 'ch2-cisc-specialization');
}
