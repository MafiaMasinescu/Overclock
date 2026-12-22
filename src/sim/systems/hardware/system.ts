import type { ModuleDef, ModuleStats } from '../../../content/schema';
import type { CommandHandler, CommandResult } from '../../commands';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { knownIds } from '../../save-validation';
import { createProximityConnectivity } from './connectivity';
import { checkFit, createHardwareState, findModule } from './layout';
import { HardwarePhysics } from './physics';
import type { ModulePerformance, PowerBalance } from './physics';
import { HW_TUNING, salvageValue } from './tuning';
import type { Connectivity, HardwareInputs, HardwareState, LayoutModule, ManualProfile, ProfileMode } from './types';

export const HARDWARE_SYSTEM_ID = 'hardware';

export interface HardwareSystemOptions {
  connectivity?: Connectivity;
  /** Effective stats of a module (research multipliers later). Call `markHardwareDirty` when they change. */
  getStats?: (state: GameState, def: ModuleDef, uid: number) => ModuleStats;
  purchaseCost?: (state: GameState, def: ModuleDef) => number;
  balancePower?: (state: GameState, dt: number, ...args: Parameters<PowerBalance>) => ReturnType<PowerBalance>;
  redirectPlacement?: (state: GameState, cmd: Parameters<CommandHandler>[1], ctx: SimContext) => CommandResult | undefined;
  onLayoutChange?: (state: GameState, ctx: SimContext) => void;
  beforeStep?: (state: GameState, hw: HardwareState) => void;
  stepInputs?: (state: GameState, inputs: HardwareInputs) => HardwareInputs;
  onMetrics?: (state: GameState, ctx: SimContext, dt: number, previousTemp: number, previousStability: number) => void;
  preventShutdown?: (state: GameState) => boolean;
  observePerformance?: (state: GameState, sample: ModulePerformance) => void;
  adjustMemoryDemand?: (state: GameState, demand: number, sample: ModulePerformance) => number;
  effectiveProfile?: (state: GameState, hw: HardwareState) => ManualProfile;
  coolingFactor?: (state: GameState, module: LayoutModule, layout: readonly LayoutModule[], hw: HardwareState) => number;
  /** Gate for `hw/place` (unlocks); default allows everything. */
  isAvailable?: (state: GameState, def: ModuleDef) => boolean;
  grid?: { w: number; h: number };
  ambientC?: number;
}

const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });
const PROFILES: readonly ProfileMode[] = ['eco', 'balanced', 'boost', 'manual'];

/** Returns `state.systems.hardware`, creating it on first use. */
export function ensureHardwareState(state: GameState, opts: { w?: number; h?: number; ambientC?: number } = {}): HardwareState {
  const existing = state.systems[HARDWARE_SYSTEM_ID] as HardwareState | undefined;
  if (existing) return existing;
  const created = createHardwareState(opts);
  state.systems[HARDWARE_SYSTEM_ID] = created;
  return created;
}

/** Called by other systems (tasks) each tick to tell the hardware how busy it is and how much memory is held. */
export function setHardwareInputs(state: GameState, inputs: Partial<HardwareInputs>): void {
  const hw = ensureHardwareState(state);
  if (inputs.load !== undefined) hw.inputs.load = inputs.load;
  if (inputs.memoryDemand !== undefined) hw.inputs.memoryDemand = inputs.memoryDemand;
}

/** Forces the physics caches to rebuild (module stats changed, e.g. by research). */
export function markHardwareDirty(state: GameState): void {
  ensureHardwareState(state).layoutRev += 1;
}

export function createHardwareSystem(defs: readonly ModuleDef[], options: HardwareSystemOptions = {}): SimSystem {
  const byId = new Map<string, ModuleDef>(defs.map((d) => [d.id, d]));
  let physicsState: GameState;
  const physics = new HardwarePhysics(byId, options.connectivity ?? createProximityConnectivity(),
    (def, uid) => options.getStats?.(physicsState, def, uid) ?? def.stats);
  const init = { w: options.grid?.w, h: options.grid?.h, ambientC: options.ambientC };
  const hwOf = (state: GameState): HardwareState => ensureHardwareState(state, init);

  const place: CommandHandler = (state, cmd, ctx) => {
    const redirected = options.redirectPlacement?.(state, cmd, ctx);
    if (redirected) return redirected;
    const hw = hwOf(state);
    const def = typeof cmd.defId === 'string' ? byId.get(cmd.defId) : undefined;
    if (!def) return fail(`unknown module: ${String(cmd.defId)}`);
    if (!Number.isInteger(cmd.x) || !Number.isInteger(cmd.y)) return fail('invalid position');
    const rotIn = cmd.rot === undefined ? 0 : cmd.rot;
    if (!Number.isInteger(rotIn)) return fail('invalid rotation');
    const rot = def.rotatable ? ((rotIn % 4) + 4) % 4 : 0;
    if (options.isAvailable && !options.isAvailable(state, def)) return fail(`module not available: ${def.id}`);
    const fit = checkFit(hw, byId, def, cmd.x, cmd.y, rot);
    if (!fit.ok) return fail(fit.error);
    const cost = options.purchaseCost?.(state, def) ?? def.cost;
    if (state.resources.cash < cost) return fail('not enough cash');
    state.resources.cash -= cost;
    ctx.recordCashFlow?.({ spent: cost });
    const uid = hw.nextUid++;
    hw.modules.push({ uid, defId: def.id, x: cmd.x, y: cmd.y, rot });
    hw.layoutRev += 1;
    options.onLayoutChange?.(state, ctx);
    return OK;
  };

  const remove: CommandHandler = (state, cmd, ctx) => {
    const hw = hwOf(state);
    const m = findModule(hw, cmd.uid);
    if (!m) return fail(`unknown module uid: ${String(cmd.uid)}`);
    const def = byId.get(m.defId);
    const refund = salvageValue(def?.cost ?? 0);
    state.resources.cash += refund;
    hw.modules.splice(hw.modules.indexOf(m), 1);
    hw.layoutRev += 1;
    ctx.emit('hw/removed', { uid: m.uid, defId: m.defId, refund });
    options.onLayoutChange?.(state, ctx);
    return OK;
  };

  const rotate: CommandHandler = (state, cmd, ctx) => {
    const hw = hwOf(state);
    const m = findModule(hw, cmd.uid);
    if (!m) return fail(`unknown module uid: ${String(cmd.uid)}`);
    const def = byId.get(m.defId);
    if (!def) return fail(`unknown module: ${m.defId}`);
    if (!def.rotatable) return fail('module is not rotatable');
    const rot = (m.rot + 1) % 4;
    const fit = checkFit(hw, byId, def, m.x, m.y, rot, m.uid);
    if (!fit.ok) return fail(fit.error);
    m.rot = rot;
    hw.layoutRev += 1;
    options.onLayoutChange?.(state, ctx);
    return OK;
  };

  const setProfile: CommandHandler = (state, cmd) => {
    if (!PROFILES.includes(cmd.profile)) return fail(`invalid profile: ${String(cmd.profile)}`);
    hwOf(state).profile = cmd.profile;
    return OK;
  };

  const setManual: CommandHandler = (state, cmd) => {
    const { freq, volt } = cmd as { freq: unknown; volt: unknown };
    const f = HW_TUNING.manualFreq;
    const v = HW_TUNING.manualVolt;
    if (typeof freq !== 'number' || !Number.isFinite(freq) || freq < f.min || freq > f.max) return fail('freq out of range');
    if (typeof volt !== 'number' || !Number.isFinite(volt) || volt < v.min || volt > v.max) return fail('volt out of range');
    const hw = hwOf(state);
    hw.manual = { freq, volt };
    hw.profile = 'manual';
    return OK;
  };

  const setThermalProtection: CommandHandler = (state, cmd) => {
    if (typeof cmd.enabled !== 'boolean') return fail('enabled must be a boolean');
    hwOf(state).thermalProtection = cmd.enabled;
    return OK;
  };

  return {
    id: HARDWARE_SYSTEM_ID,
    validateSave: (state) => {
      const hw = state.systems.hardware as HardwareState | undefined;
      if (hw) knownIds(hw.modules.map((module) => module.defId), byId, 'hardware.modules');
    },
    step(state, ctx, dt) {
      physicsState = state;
      const hw = hwOf(state);
      options.beforeStep?.(state, hw);
      const inputs = hw.inputs;
      const previousTemp = hw.metrics.maxTempC;
      const previousStability = hw.metrics.factors.stability;
      hw.inputs = options.stepInputs?.(state, inputs) ?? inputs;
      try {
        physics.step(hw, dt, ctx.emit, options.observePerformance &&
          ((sample) => options.observePerformance!(state, sample)), options.preventShutdown?.(state),
          options.adjustMemoryDemand && ((demand, sample) => options.adjustMemoryDemand!(state, demand, sample)),
          options.effectiveProfile?.(state, hw),
          options.coolingFactor && ((module, layout) => options.coolingFactor!(state, module, layout, hw)),
          options.balancePower && ((...args) => options.balancePower!(state, dt, ...args)));
      } finally {
        hw.inputs = inputs;
      }
      options.onMetrics?.(state, ctx, dt, previousTemp, previousStability);
    },
    commands: {
      'hw/place': place,
      'hw/remove': remove,
      'hw/rotate': rotate,
      'hw/setProfile': setProfile,
      'hw/setManual': setManual,
      'hw/setThermalProtection': setThermalProtection,
    },
  };
}
