import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import type { HardwareState } from '../hardware';
import { reconcile } from '../network';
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
