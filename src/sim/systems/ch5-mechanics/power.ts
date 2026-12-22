import type { GameState } from '../../state';
import { HW_TUNING, type Connectivity } from '../hardware';
import type { PowerBalance } from '../hardware/physics';
import { chapter, type HasFeature, type Policy } from './state';

export function createPowerBalance(network: Connectivity, has: HasFeature,
  policy: (state: GameState, feature: Policy) => boolean, gridDisturbed: (state: GameState) => boolean) {
  return (state: GameState, dt: number, ...[layout, pools, base, demand]: Parameters<PowerBalance>) => {
    const reserve = policy(state, 'ch5-grid-reserve');
    const storage = has(state, 'ch5-onsite-storage');
    const dispatch = has(state, 'ch5-energy-dispatch');
    if (!reserve && !storage && !dispatch) return;
    const supply = base.slice();

    if (reserve) {
      for (const m of layout) {
        if (m.defId !== 'ch5-campus-substation') continue;
        const held = (m.stats.powerSupply ?? 0) * HW_TUNING.powerUnitW * 0.15;
        const pool = pools[m.index]!;
        // Keep headroom on normal days. Emergency capacity covers the first part of a grid derating.
        supply[pool]! += gridDisturbed(state) ? Math.min(held, Math.max(0, demand[pool]! - supply[pool]!)) : -held;
      }
    }

    if (dispatch) {
      for (const controller of layout.filter((m) => m.defId === 'ch5-grid-dispatch')) {
        const sites = new Set(layout.filter((m) => m.stats.powerSupply &&
          Number.isFinite(network.dataDistance(controller, m))).map((m) => pools[m.index]!));
        let capacity = controller.stats.powerSupply! * HW_TUNING.powerUnitW * 0.1;
        for (const receiver of sites) {
          for (const donor of sites) {
            const sent = Math.min(capacity, Math.max(0, supply[donor]! - demand[donor]!),
              Math.max(0, demand[receiver]! - supply[receiver]!) / 0.85);
            supply[donor]! -= sent;
            supply[receiver]! += sent * 0.85;
            capacity -= sent;
          }
        }
      }
    }

    let chargingW = 0;
    if (storage && dt > 0) {
      const batteries = layout.filter((m) => m.defId === 'ch5-onsite-generation');
      if (batteries.length) {
        const stored = chapter(state).chargeWs;
        for (const battery of batteries) {
          const pool = pools[battery.index]!;
          const rate = battery.stats.powerSupply! * HW_TUNING.powerUnitW * 0.25;
          const charge = stored[battery.uid] ?? 0;
          const headroom = supply[pool]! - demand[pool]!;
          const drawn = Math.min(rate, Math.max(0, headroom), Math.max(0, (rate * 30 - charge) / (dt * 0.8)));
          const delivered = Math.min(rate, Math.max(0, -headroom), charge / dt);
          stored[battery.uid] = charge + (drawn * 0.8 - delivered) * dt;
          supply[pool]! += delivered - drawn;
          chargingW += drawn;
        }
      }
    }
    return { supplyW: supply, chargingW };
  };
}
