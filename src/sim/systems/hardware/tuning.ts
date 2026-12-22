/**
 * Every tunable of the hardware physics lives here (units: °C, seconds, W, FLOPS).
 * Module `stats` in content are abstract Ch0 units; the `*Unit*` constants below turn them into real units.
 * Heat, diffusion and stability constants are ported from the vertical-slice prototype so the relative balance is kept.
 */
export const HW_TUNING = {
  defaultGrid: { w: 16, h: 10 },
  ambientC: 24,

  /** 1 compute unit (one tube bank at 1.0x) = this many FLOPS. */
  flopsPerComputeUnit: 400,
  /** 1 power unit (content `powerSupply` / `powerDraw`) = this many watts. */
  powerUnitW: 1000,
  standbyPowerFraction: 0.35,

  /** Overclock profiles: frequency multiplier and voltage (relative to nominal 1.0). */
  profiles: {
    eco: { freq: 0.8, volt: 0.9 },
    balanced: { freq: 1, volt: 1 },
    boost: { freq: 1.25, volt: 1.2 },
  },
  manualFreq: { min: 0.7, max: 1.65 },
  manualVolt: { min: 0.85, max: 1.3 },

  heat: {
    /** °C per second per content `heat` unit. */
    gain: 2.5,
    /** Same scale for cooling strength, so fans keep the prototype ratio to heat sources. */
    coolingGain: 2.5,
    /** Compute heat while idle, as a fraction of the busy heat (busy = `inputs.load` 1). */
    idleFraction: 0.35,
    /** Per-second exchange with the neighbour average (local diffusion). */
    diffusion: 0.5,
    /** Per-second loss towards ambient. */
    ambientLoss: 0.04,
  },

  thermal: {
    /** Compute is unaffected below this temperature. */
    fullBelowC: 75,
    /** Factor curve: (75 C, 1) -> (100 C, 0.6) -> (118 C, 0.4). */
    midC: 100,
    midFactor: 0.6,
    shutdownC: 118,
    shutdownFactor: 0.4,
    /** With thermal protection off the factor keeps falling past the shutdown point, down to this floor at `floorC`. */
    unprotectedFloor: 0.15,
    unprotectedFloorC: 150,
    shutdownSeconds: 10,
    /** After the timer, the system restarts only once the hottest module is below this. */
    restartBelowC: 100,
  },

  stability: {
    /** Frequency limit = base + perVolt * voltage. */
    limitBase: 0.6,
    limitPerVolt: 0.55,
    overFreqPenalty: 2.5,
    hotFromC: 90,
    hotPenaltyPerC: 0.012,
    floor: 0.15,
  },

  interconnect: {
    perCell: 0.06,
    maxCells: 6,
    /** Compute modules with no memory module at all. */
    noMemory: 0.5,
    /** Memory exists but is not reachable. */
    unreachable: 0.25,
  },

  memory: {
    /** Memory modules need at least this power factor to count. */
    minPowerFactor: 0.3,
    /**
     * Memory does not scale with the compute clock. With capacity/demand ratio r < 1 the memory can feed
     * `r * (1 + headroom * clamp((r - headroomFrom) / (1 - headroomFrom)))` times the NOMINAL (1.0x) compute rate.
     * Compute above that cap only leaks through at `leak`: this is what makes Boost "barely help" when memory-bound.
     */
    headroom: 0.65,
    headroomFrom: 0.5,
    leak: 0.05,
  },

  /** Salvage returns 35% of list price, rounded to dollars, for removal and transitions. */
  salvageRate: 0.35,
  /** Adaptable modules can pay 30% of list price to retain full performance for the new generation. */
  retrofitRate: 0.30,
  /** Adaptable modules lose 10% of output. Adaptable memory retains capacity at higher power draw. */
  unadaptedFactor: 0.9,
  /** Obsolete modules lose half of their output and capacity. */
  obsoleteFactor: 0.5,
  /** A factor average above this counts as "not limiting". */
  limitingThreshold: 0.985,
  /** Internal integration step used by `evaluateLayout`. */
  evaluateDt: 0.1,
} as const;

export function salvageValue(cost: number): number {
  return Math.round(cost * HW_TUNING.salvageRate);
}
