import type { ModuleDef } from '../../../content/schema';
import type { CommandHandler } from '../../commands';
import { finite, integer, list, record, ref, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import { checkFit, type HardwareState, type PlacedModule } from '../hardware';
import { HW_TUNING } from '../hardware/tuning';
import { reconcile } from '../network';
import { SIDES } from '../network/grid';
import { ensureCh2State, readCh2State, type Blueprint } from './state';

const LIMIT = 12;

function isName(value: unknown): value is string {
  return typeof value === 'string' && value === value.trim() && value.length > 0 && value.length <= 60;
}

export const saveBlueprint: CommandHandler = (state, { name }, ctx) => {
  if (!isName(name)) return { ok: false, error: 'ch2.mechanics.error.blueprintName' };
  const hw = state.systems.hardware as HardwareState | undefined;
  if (!hw?.modules.length) return { ok: false, error: 'ch2.mechanics.error.emptyGrid' };
  const entries = ensureCh2State(state).blueprints;
  const index = entries.findIndex((entry) => entry.name === name);
  if (index < 0 && entries.length >= LIMIT) return { ok: false, error: 'ch2.mechanics.error.blueprintLimit' };
  const blueprint: Blueprint = structuredClone({
    name, grid: { w: hw.w, h: hw.h }, profile: hw.profile, manual: hw.manual, thermalProtection: hw.thermalProtection,
    modules: hw.modules, cables: reconcile(state, ctx.content.modules).network?.cables ?? [],
  });
  if (index < 0) entries.push(blueprint);
  else entries[index] = blueprint;
  ctx.emit('ch2/blueprint-saved', { name });
  return { ok: true };
};

export const removeBlueprint: CommandHandler = (state, { name }, ctx) => {
  const entries = readCh2State(state)?.blueprints;
  const index = entries?.findIndex((entry) => entry.name === name) ?? -1;
  if (!entries || index < 0) return { ok: false, error: 'ch2.mechanics.error.unknownBlueprint' };
  entries.splice(index, 1);
  ctx.emit('ch2/blueprint-removed', { name });
  return { ok: true };
};

export function validateBlueprints(value: unknown, defs: ReadonlyMap<string, ModuleDef>): void {
  const entries = list(value, 'ch2.blueprints');
  requireSave(entries.length <= LIMIT, 'ch2.blueprints length');
  const names = new Set<string>();
  for (const entry of entries) {
    const bp = record(entry, 'ch2 blueprint');
    requireSave(isName(bp.name) && !names.has(bp.name), 'blueprint name');
    names.add(bp.name);
    requireSave(['eco', 'balanced', 'boost', 'manual'].some((mode) => mode === bp.profile), 'blueprint profile');
    const manual = record(bp.manual, 'blueprint manual profile');
    finite(manual.freq, 'blueprint frequency', HW_TUNING.manualFreq.min, HW_TUNING.manualFreq.max);
    finite(manual.volt, 'blueprint voltage', HW_TUNING.manualVolt.min, HW_TUNING.manualVolt.max);
    requireSave(typeof bp.thermalProtection === 'boolean', 'blueprint thermal protection');
    const gridSize = record(bp.grid, 'blueprint grid');
    const w = integer(gridSize.w, 'blueprint width', 1);
    const h = integer(gridSize.h, 'blueprint height', 1);
    const modules: PlacedModule[] = list(bp.modules, 'blueprint modules').map((value) => {
      const m = record(value, 'blueprint module');
      return {
        uid: integer(m.uid, 'blueprint uid', 1), defId: ref(m.defId, defs, 'blueprint module id'),
        x: integer(m.x, 'blueprint x', 0, w - 1), y: integer(m.y, 'blueprint y', 0, h - 1),
        rot: integer(m.rot, 'blueprint rotation', 0, 3),
      };
    });
    const uids = new Set(modules.map(({ uid }) => uid));
    requireSave(modules.length > 0 && modules.length === uids.size, 'blueprint module ids');
    const layout = { w, h, modules } as HardwareState;
    for (const m of modules) {
      requireSave(checkFit(layout, defs, defs.get(m.defId)!, m.x, m.y, m.rot, m.uid).ok, 'blueprint footprint');
    }

    const ids = new Set<number>();
    for (const value of list(bp.cables, 'blueprint cables')) {
      const cable = record(value, 'blueprint cable');
      const id = integer(cable.id, 'blueprint cable id', 1);
      requireSave(!ids.has(id) && (cable.net === 'power' || cable.net === 'data'), 'blueprint cable type/id');
      ids.add(id);
      for (const end of [cable.from, cable.to]) {
        const port = record(end, 'blueprint cable port');
        requireSave(uids.has(integer(port.uid, 'blueprint port uid')) && SIDES.some((side) => side === port.side), 'blueprint port');
      }
      const cells = list(cable.cells, 'blueprint cable path');
      requireSave(cells.length > 0, 'blueprint cable path length');
      for (const value of cells) {
        const cell = record(value, 'blueprint cable cell');
        integer(cell.x, 'blueprint cable x', 0, w - 1);
        integer(cell.y, 'blueprint cable y', 0, h - 1);
      }
    }
  }
}
