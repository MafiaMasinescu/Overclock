import type { ContractCategory, ItemId, StageId } from './types';

export interface StageDef {
  /** Seconds of work per cell are `60 * work / speed`: a larger number = a harder stage. */
  work: number;
  /** Multiplies the operator's error rate on this stage. */
  errorMult: number;
  /** Difference method: row r needs the same stage of row r-1 to be finished first. */
  chained: boolean;
}

export interface OperatorCard {
  /** Cells per minute on a stage of weight 1. */
  speed: number;
  /** Chance that a finished cell is wrong. */
  errorRate: number;
  /** Speed multiplier on particular stages. */
  specialty: Partial<Record<StageId, number>>;
  /** Dollars per minute while employed. */
  wage: number;
  /** Cells (rows) checked per minute while on a checker post. */
  checkSpeed: number;
  /** Chance that a check finds a wrong cell. */
  catchChance: number;
}

export interface ContractDef {
  id: string;
  tier: number;
  category: ContractCategory;
  rows: number;
  /** Full payout in dollars (before quality and lateness penalties). */
  payout: number;
  /** Seconds after acceptance. */
  deadlineSeconds: number;
  /** Multipliers on the stage work of this particular table. */
  stageWork: Partial<Record<StageId, number>>;
  /** Multiplies every error chance on this table (the tutorial table is nearly clean). */
  errorScale: number;
}

/** Every number the prologue balance depends on lives here. */
export const PROLOGUE_TUNING = {
  startingCash: 150,
  /** Per-room-second window used by the rolling metrics. */
  windowSeconds: 60,
  /** How often the cached metrics are refreshed (room seconds). */
  metricsIntervalSeconds: 0.5,
  /** Fewer checks than this in the window: the observed error rate is only a rough guess. */
  errorRateMinSample: 8,

  stages: {
    lookup: { work: 1.0, errorMult: 0.7, chained: false },
    multiply: { work: 1.5, errorMult: 1.4, chained: false },
    punch: { work: 0.5, errorMult: 0.5, chained: false },
    accumulate: { work: 1.0, errorMult: 1.0, chained: true },
    transcribe: { work: 0.6, errorMult: 0.8, chained: false },
  } satisfies Record<StageId, StageDef>,
  baseStages: ['lookup', 'multiply', 'accumulate', 'transcribe'] satisfies StageId[],

  floater: { speedFactor: 0.8, errorFactor: 1.15 },
  /** Work speed multiplier while wages cannot be paid. */
  unpaidSpeedFactor: 0.5,
  maxErrorRate: 0.5,

  operators: {
    ruth: { speed: 34, errorRate: 0.025, specialty: {}, wage: 9, checkSpeed: 12, catchChance: 0.75 },
    edna: { speed: 24, errorRate: 0.006, specialty: {}, wage: 8, checkSpeed: 9, catchChance: 0.9 },
    walt: { speed: 46, errorRate: 0.06, specialty: {}, wage: 9, checkSpeed: 14, catchChance: 0.55 },
    frances: { speed: 34, errorRate: 0.02, specialty: { multiply: 1.5 }, wage: 12, checkSpeed: 10, catchChance: 0.75 },
    harold: { speed: 22, errorRate: 0.012, specialty: {}, wage: 11, checkSpeed: 13, catchChance: 0.95 },
    june: { speed: 40, errorRate: 0.03, specialty: { lookup: 1.4, transcribe: 1.3 }, wage: 10, checkSpeed: 12, catchChance: 0.7 },
    otis: { speed: 58, errorRate: 0.09, specialty: {}, wage: 8, checkSpeed: 15, catchChance: 0.5 },
    lena: { speed: 29, errorRate: 0.006, specialty: { accumulate: 1.3 }, wage: 12, checkSpeed: 10, catchChance: 0.88 },
  } satisfies Record<string, OperatorCard>,
  startingOperators: ['ruth', 'edna', 'walt'],
  hireFee: 40,
  maxOperators: 8,

  calculator: {
    /** Price of the 1st, 2nd, 3rd unit. */
    prices: [250, 450, 700],
    stage: 'multiply' satisfies StageId,
    speedMultiplier: 2.4,
    errorMultiplier: 0.5,
  },
  tabulator: {
    price: 900,
    /** Cells per minute on a stage of weight 1. */
    speed: 55,
    errorRate: 0.004,
    automatedStage: 'accumulate' satisfies StageId,
    /** Stage inserted before the automated one: the cards must be punched by hand. */
    punchStage: 'punch' satisfies StageId,
  },

  contracts: {
    'ballistic-1': { id: 'ballistic-1', tier: 1, category: 'military', rows: 5, payout: 140, deadlineSeconds: 100, stageWork: {}, errorScale: 0 },
    'ballistic-2': { id: 'ballistic-2', tier: 2, category: 'military', rows: 18, payout: 480, deadlineSeconds: 175, stageWork: { multiply: 1.25 }, errorScale: 1 },
    'weather-2': { id: 'weather-2', tier: 2, category: 'civilian', rows: 18, payout: 430, deadlineSeconds: 195, stageWork: { lookup: 1.4, multiply: 0.8 }, errorScale: 1 },
    'ballistic-3': { id: 'ballistic-3', tier: 3, category: 'military', rows: 20, payout: 950, deadlineSeconds: 170, stageWork: { multiply: 1.25 }, errorScale: 1 },
    'actuarial-3': { id: 'actuarial-3', tier: 3, category: 'civilian', rows: 20, payout: 870, deadlineSeconds: 190, stageWork: { accumulate: 1.5 }, errorScale: 1 },
    'ballistic-final': { id: 'ballistic-final', tier: 4, category: 'military', rows: 160, payout: 6000, deadlineSeconds: 420, stageWork: { multiply: 1.25 }, errorScale: 1 },
    'census-final': { id: 'census-final', tier: 4, category: 'civilian', rows: 160, payout: 5400, deadlineSeconds: 480, stageWork: { accumulate: 1.3 }, errorScale: 1 },
  } satisfies Record<string, ContractDef>,
  firstContract: 'ballistic-1',
  /** Accepting a contract of this tier announces the machine. */
  finalTier: 4,

  delivery: {
    /** Each wrong row left in a delivered table removes `badRowPenalty / rows` of the payout. */
    badRowPenalty: 1.5,
    minQuality: 0.35,
    /** Payout lost per minute of lateness (fraction), floored by `minLateFactor`. */
    latePenaltyPerMinute: 0.25,
    minLateFactor: 0.5,
    cleanReputation: 1,
  },

  bottleneck: {
    /** Ready cells waiting at a stage before it can count as a bottleneck. */
    minQueue: 4,
    /** Seconds the queue would need to drain at the current capacity. */
    minDrainSeconds: 20,
    /** The same bottleneck must persist this long before the event is emitted. */
    holdSeconds: 8,
    /** No bottleneck events during the tutorial table. */
    minTier: 2,
    /** A fresh table always has a surge at the start: events only after the contract has been running this long. */
    minContractSeconds: 55,
  },

  /**
   * Shop unlocks. Calculator: after the first bottleneck, or once this tier has been delivered.
   * Tabulator: after a calculator was bought, or once a contract of this tier has been accepted.
   */
  unlocks: { calculatorDeliveredTier: 2, tabulatorReachedTier: 3 },

  machine: {
    /** Seconds between accepting the final contract and the machine arriving. */
    arrivalDelaySeconds: 40,
    /** The machine arrives anyway after this many room seconds, so nobody gets stuck. */
    autoArrivalSeconds: 720,
  },

  skip: { bonusCash: 3000, calculators: 1, tabulator: true, operatorTeam: true },
} as const;

export type OperatorId = keyof typeof PROLOGUE_TUNING.operators;
export type ContractId = keyof typeof PROLOGUE_TUNING.contracts;
export const ITEM_IDS: ItemId[] = ['calculator', 'tabulator'];

export function getOperatorCard(id: string): OperatorCard | undefined {
  return Object.hasOwn(PROLOGUE_TUNING.operators, id) ? PROLOGUE_TUNING.operators[id as OperatorId] : undefined;
}

export function getContractDef(id: string): ContractDef | undefined {
  return Object.hasOwn(PROLOGUE_TUNING.contracts, id) ? PROLOGUE_TUNING.contracts[id as ContractId] : undefined;
}

export function contractsOfTier(tier: number): ContractDef[] {
  return Object.values(PROLOGUE_TUNING.contracts).filter((c) => c.tier === tier);
}

/** Work weight of a stage within a given contract. */
export function stageWeight(contractId: string, stage: StageId): number {
  const mult = getContractDef(contractId)?.stageWork[stage] ?? 1;
  return PROLOGUE_TUNING.stages[stage].work * mult;
}
