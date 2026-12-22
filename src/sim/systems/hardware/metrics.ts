import type { HardwareMetrics } from './types';
import { HW_TUNING } from './tuning';

export function emptyMetrics(): HardwareMetrics {
  return {
    theoreticalFlops: 0,
    usefulFlops: 0,
    factors: { power: 1, thermal: 1, memory: 1, interconnect: 1, stability: 1 },
    powerSupplyW: 0,
    powerDemandW: 0,
    powerReserve: 0,
    maxTempC: HW_TUNING.ambientC,
    avgTempC: HW_TUNING.ambientC,
    limitingFactor: null,
    offline: false,
    freq: 1,
    volt: 1,
  };
}
