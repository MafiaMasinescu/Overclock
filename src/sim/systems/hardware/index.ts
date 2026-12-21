export { HW_TUNING } from './tuning';
export { createHardwareSystem, ensureHardwareState, setHardwareInputs, markHardwareDirty, HARDWARE_SYSTEM_ID } from './system';
export type { HardwareSystemOptions } from './system';
export { evaluateLayout } from './evaluate';
export type { EvaluateOptions, EvaluationResult } from './evaluate';
export { createProximityConnectivity, footprintDistance } from './connectivity';
export { createHardwareState, footprint, checkFit } from './layout';
export { HardwarePhysics, thermalFactor, stabilityFactor, resolveProfile, memoryCapMultiple } from './physics';
export type {
  Connectivity,
  FactorBreakdown,
  FactorName,
  HardwareInputs,
  HardwareMetrics,
  HardwareState,
  LayoutModule,
  ManualProfile,
  OverclockProfile,
  PlacedModule,
  PowerSupply,
  ProfileMode,
} from './types';
