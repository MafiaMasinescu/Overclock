import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import { readCh2State } from '../ch2-mechanics';
import { ensureHardwareState } from '../hardware';
import { HW_TUNING } from '../hardware/tuning';
import { getNetworkState } from '../network';

export function rackCommands(place: CommandHandler, connect: CommandHandler) {
  // Stage the entire purchase so an overlap, broken route or lack of cash leaves the live rack alone.
  function editLayout(edit: CommandHandler): CommandHandler {
    return (state, cmd, ctx) => {
      const draft: GameState = { ...state, resources: { ...state.resources }, systems: { ...state.systems } };
      draft.systems.hardware = structuredClone(state.systems.hardware);
      const hw = ensureHardwareState(draft);
      const previous = getNetworkState(state);
      if (previous) draft.systems.network = { ...structuredClone(previous), autoRouting: false };
      const result = edit(draft, cmd, { ...ctx, emit() {}, recordCashFlow: undefined });
      if (!result.ok) return result;
      const network = getNetworkState(draft);
      if (network) {
        network.autoRouting = previous?.autoRouting ?? false;
        state.systems.network = network;
      }
      hw.layoutRev++;
      state.systems.hardware = hw;
      const spent = state.resources.cash - draft.resources.cash;
      state.resources.cash = draft.resources.cash;
      ctx.recordCashFlow?.({ spent });
      return result;
    };
  }

  return {
    replicate: editLayout((state, { name, x, y }, ctx) => {
      const blueprint = readCh2State(state)?.blueprints.find((entry) => entry.name === name);
      if (!blueprint) return { ok: false, error: 'ch3.error.blueprint' };
      if (!Number.isInteger(x) || !Number.isInteger(y)) return { ok: false, error: 'ch3.error.rackFit' };
      const hw = ensureHardwareState(state);
      const originalCables = getNetworkState(state)?.cables.length ?? 0;
      const originX = Math.min(...blueprint.modules.map((m) => m.x));
      const originY = Math.min(...blueprint.modules.map((m) => m.y));
      const dx = x - originX;
      const dy = y - originY;
      const uids = new Map<number, number>();
      for (const { uid, defId, rot, x, y } of blueprint.modules) {
        uids.set(uid, hw.nextUid);
        if (!place(state, { type: 'hw/place', defId, rot, x: x + dx, y: y + dy }, ctx).ok) {
          return { ok: false, error: 'ch3.error.rackFit' };
        }
      }
      if ((getNetworkState(state)?.cables.length ?? 0) < originalCables) {
        return { ok: false, error: 'ch3.error.rackFit' };
      }
      for (const { net, from, to, cells } of blueprint.cables) {
        const result = connect(state, {
          type: 'net/connect', net, from: { ...from, uid: uids.get(from.uid)! },
          to: { ...to, uid: uids.get(to.uid)! }, cells: cells.map(({ x, y }) => ({ x: x + dx, y: y + dy })),
        }, ctx);
        if (!result.ok) return { ok: false, error: 'ch3.error.rackFit' };
      }
      return { ok: true };
    }),
    expand: editLayout((state, _cmd, ctx) => {
      const hw = ensureHardwareState(state);
      const row = hw.h;
      const bayHeight = HW_TUNING.defaultGrid.h;
      if (row >= 4 * bayHeight) return { ok: false, error: 'ch3.error.facilityFull' };
      hw.h += bayHeight;
      hw.temps.push(...Array<number>(bayHeight * hw.w).fill(hw.ambientC));
      return place(state, { type: 'hw/place', defId: 'ch3-datacenter-pdu', x: 0, y: row }, ctx).ok
        ? { ok: true } : { ok: false, error: 'ch3.error.facilityCost' };
    }),
  };
}
