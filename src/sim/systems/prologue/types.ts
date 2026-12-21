/** State and command shapes of the Prologue "Sala de calcul" (1946). Everything here is plain JSON. */

export type StageId = 'lookup' | 'multiply' | 'punch' | 'accumulate' | 'transcribe';
export type ItemId = 'calculator' | 'tabulator';
export type ContractCategory = 'military' | 'civilian';
export type Phase = 'room' | 'machine' | 'skipped';

/** `any` = a floater: takes the ready cell of the latest stage, slower and sloppier than a specialist. */
export type WorkStage = StageId | 'any';

export type Post = { kind: 'work'; stage: WorkStage } | { kind: 'check'; stage: StageId };

export interface Target {
  row: number;
  stage: StageId;
}

export interface OperatorState {
  /** Id of the card in `PROLOGUE_TUNING.operators`. */
  id: string;
  post: Post | null;
  /** Holds a mechanical calculator (only matters on the multiply stage). */
  calculator: boolean;
  /** The cell currently being worked on or checked. */
  target: Target | null;
  /** Seconds spent on `target`. */
  progress: number;
  /** Seconds `target` needs in total. */
  need: number;
}

export interface MachineState {
  owned: boolean;
  target: Target | null;
  progress: number;
  need: number;
}

/**
 * One cell is a bit set (see cells.ts): status (pending/working/done), own error, effective "bad"
 * (own error or an inherited one), checked, redo (caught earlier, shown red), check claim.
 */
export interface ContractState {
  id: string;
  tier: number;
  rows: number;
  /** Prologue seconds at which the contract was accepted / is due. */
  acceptedAt: number;
  deadlineAt: number;
  /** cells[row][stageIndex], stage order = `PrologueState.stages`. */
  cells: number[][];
}

export interface DeliveryRecord {
  contractId: string;
  tier: number;
  at: number;
  payout: number;
  badRows: number;
  lateSeconds: number;
}

export interface StageMetrics {
  stage: StageId | 'verify';
  /** Cells ready to be worked (previous stage done) and not finished; for `verify`: finished rows waiting for a check. */
  queue: number;
  /** Operators/machines busy on it right now. */
  working: number;
  /** Cells not yet done. */
  remaining: number;
  /** Cells (rows for `verify`) per minute with the current staffing. Floaters are counted where they are needed most. */
  capacity: number;
  /** Seconds needed to drain `queue` at `capacity`; null = never (no capacity). */
  drainSeconds: number | null;
}

export interface PrologueMetrics {
  /** Rows that passed their final check during the last minute, per minute. */
  validRowsPerMinute: number;
  /** Observed error rate over the last minute: errors caught / checks done. Not the hidden true rate. */
  errorRate: number;
  /** Number of checks behind `errorRate`; with a small sample the UI should say the figure is rough. */
  errorRateSample: number;
  errorRateReliable: boolean;
  stages: StageMetrics[];
  /** Stage whose queue cannot be drained fast enough, or null. */
  bottleneck: StageId | 'verify' | null;
  /** Prologue seconds; null = no active contract or it cannot finish with the current staffing. */
  projectedFinishAt: number | null;
  deadlineAt: number | null;
  /** deadlineAt - projectedFinishAt (negative = will be late). */
  slackSeconds: number | null;
  /** Wages could not be paid: everybody works slower. */
  unpaid: boolean;
}

export interface PrologueResult {
  outcome: 'machine' | 'skipped';
  /** The team carries over into Chapter 0. */
  operatorTeam: boolean;
  operators: number;
  calculators: number;
  tabulator: boolean;
  /** Cash handed out by the skip. */
  cashBonus: number;
}

export interface PrologueStats {
  rowsValidated: number;
  cellsDone: number;
  errorsMade: number;
  errorsCaught: number;
  cellsRedone: number;
  wagesPaid: number;
  earned: number;
}

export interface PrologueState {
  phase: Phase;
  /** The room clock is stopped (the rest of the game keeps running). */
  roomPaused: boolean;
  /** Seconds of room time (frozen while paused or after the room phase ends). */
  elapsed: number;
  /** Current stage order; `punch` is inserted when the tabulator is bought. */
  stages: StageId[];
  roster: OperatorState[];
  calculators: number;
  tabulator: MachineState;
  contract: ContractState | null;
  /** Contract ids the player may accept now. */
  offers: string[];
  deliveredTier: number;
  deliveries: DeliveryRecord[];
  unpaid: boolean;
  machineArrivesAt: number | null;
  firstBottleneckAt: number | null;
  /** Stage seen as the bottleneck right now and since when (for the sustained-hold rule). */
  bottleneckCandidate: string | null;
  bottleneckSince: number;
  bottleneckReported: string | null;
  /** Timestamps (room seconds) inside the rolling window. */
  windows: { rows: number[]; checks: number[]; caught: number[] };
  stats: PrologueStats;
  metrics: PrologueMetrics;
  metricsAt: number;
  result: PrologueResult | null;
}

export type PrologueCommand =
  | { type: 'prologue/assign'; operatorId: string; post: Post | null }
  | { type: 'prologue/hire'; operatorId: string }
  | { type: 'prologue/fire'; operatorId: string }
  | { type: 'prologue/buy'; item: ItemId; operatorId?: string }
  | { type: 'prologue/equip'; operatorId: string; equipped: boolean }
  | { type: 'prologue/acceptContract'; contractId: string }
  | { type: 'prologue/setPaused'; paused: boolean }
  | { type: 'prologue/skip' };
