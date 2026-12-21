export interface TaskTuning {
  /** Active (running) slots at the start; research can raise `TasksState.slots`. */
  baseSlots: number;
  /** Held tasks allowed at once (they keep their state but free the slot and the memory). */
  maxHeld: number;

  /** Offers on the board at the same time. */
  maxOffers: number;
  /** Offers drawn at once the first time the system runs. */
  initialOffers: number;
  /** Sim seconds between refills while the board has room. */
  offerIntervalSec: number;
  /** Relative pick weight per task kind. */
  offerWeights: { service: number; project: number; experiment: number };
  /** A declined or abandoned (non-military) task stays off the board this long. */
  cooldownSec: number;

  /** 1 compute unit (a content `minCompute` of 1) = this many FLOPS; must match the hardware tuning. */
  flopsPerUnit: number;
  /** Task work done per compute unit per second. Calibrates how long content `work` takes on real hardware. */
  workPerUnitSec: number;
  /** Progress speed multiplier when a task's compute share is below its (stage) `minCompute`. */
  belowMinFactor: number;
  /** Largest weight the player can give a task (weights are relative). */
  maxWeight: number;
  /** `load` written to the hardware while at least one task is running. */
  busyLoad: number;

  /** Late projects pay down to this fraction of the full price. */
  lateFloor: number;
  /** Lateness (as a fraction of the task's `deadlineSec`) at which the pay reaches the floor. */
  lateFullFraction: number;

  /** Reputation lost on abandon = max(abandonRepMin, round(task reputation * abandonRepFraction)); not for services. */
  abandonRepFraction: number;
  abandonRepMin: number;
  /** Cash fee on abandoning a project, as a fraction of its pay. */
  abandonCashFraction: number;

  /** Fraction of total progress a running project loses on a thermal shutdown. */
  shutdownProgressLoss: number;
  /** Fixed cash cost of the intervention, once per shutdown (any running project). */
  shutdownCost: number;
  /** Tag that makes a task "volunteer type": hold costs nothing and its deadline pauses. */
  volunteerTag: string;
}

export const TASK_TUNING: TaskTuning = {
  baseSlots: 2,
  maxHeld: 3,

  maxOffers: 5,
  initialOffers: 4,
  offerIntervalSec: 25,
  offerWeights: { service: 1, project: 1, experiment: 1 },
  cooldownSec: 120,

  flopsPerUnit: 400,
  workPerUnitSec: 6,
  belowMinFactor: 0.4,
  maxWeight: 10,
  busyLoad: 1,

  lateFloor: 0.4,
  lateFullFraction: 0.5,

  abandonRepFraction: 0.5,
  abandonRepMin: 1,
  abandonCashFraction: 0.1,

  shutdownProgressLoss: 0.05,
  shutdownCost: 250,
  volunteerTag: 'volunteer',
};
