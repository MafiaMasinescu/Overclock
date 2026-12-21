import type { ResearchDef, ResearchId } from '../../../content/schema';
import type { GameState } from '../../state';

export const SYSTEM_ID = 'research';

/** Research jobs that can run at once. Going to 2 slots is a constant change plus UI. */
export const RESEARCH_SLOTS = 1;

/** Game seconds (at 1x sim time) a respec takes before its Research Data refund arrives. */
export const RESPEC_DELAY_SEC = 60;

/** Experiments never get a chance above this, however many failures stack up. */
export const CHANCE_CAP = 0.95;

/** Added to an experiment's base chance for every recorded failure. */
export const CHANCE_BONUS_PER_FAILURE = 0.15;

export interface ActiveResearch {
  readonly id: ResearchId;
  progressSec: number;
}

export interface RespecJob {
  readonly id: ResearchId;
  remainingSec: number;
}

export interface RespecRecord {
  readonly id: ResearchId;
  readonly tick: number;
}

/** Lives in `state.systems.research`. Plain JSON, no classes. */
export interface ResearchState {
  completed: ResearchId[];
  /** Jobs in progress; never longer than RESEARCH_SLOTS. */
  active: ActiveResearch[];
  /** Failed experiment attempts per node. Kept after a respec, so knowledge is not lost. */
  diagnosticData: Record<ResearchId, number>;
  /** Shared starting diagnostics from the Methodology Lab, spent on experiment attempts. */
  diagnosticReserve?: number;
  /** The respec in progress, if any. One at a time. */
  respec: RespecJob | null;
  respecHistory: RespecRecord[];
  /**
   * Research progress multiplier (1 = normal). Another system, such as compute reservation,
   * sets it. Progress per tick = dt * computeFactor.
   */
  computeFactor: number;
}

export function createResearchState(): ResearchState {
  return {
    completed: [],
    active: [],
    diagnosticData: {},
    respec: null,
    respecHistory: [],
    computeFactor: 1,
  };
}

/** Read-only view for UI and other systems. Returns a fresh default when the system has never stepped. */
export function readResearchState(state: GameState): ResearchState {
  return (state.systems[SYSTEM_ID] as ResearchState | undefined) ?? createResearchState();
}

/** Mutable access for the system and its commands. Creates the state on first use. */
export function ensureResearchState(state: GameState): ResearchState {
  let research = state.systems[SYSTEM_ID] as ResearchState | undefined;
  if (!research) {
    research = createResearchState();
    state.systems[SYSTEM_ID] = research;
  }
  return research;
}

/**
 * Success chance for the next attempt of an experiment (successChance < 1).
 * Each recorded failure adds CHANCE_BONUS_PER_FAILURE, capped at CHANCE_CAP.
 */
export function chanceFor(def: ResearchDef, diagnosticData: number): number {
  return Math.min(CHANCE_CAP, def.successChance + CHANCE_BONUS_PER_FAILURE * diagnosticData);
}

/** Half of an amount, rounded down. Used for cancel refunds, respec cash cost and respec RD refund. */
export function half(amount: number): number {
  return Math.floor(amount / 2);
}
