import type { TaskDef } from '../../../content/schema';
import type { GameState } from '../../state';
import { footprintDistance, HW_TUNING, type Connectivity, type LayoutModule } from '../hardware';
import type { ModulePerformance } from '../hardware/physics';
import { architectureOf, readChapter, type HasFeature, type Policy } from './state';

/** Converter bandwidth each linked compute module needs for the full optical gain. */
const CONVERSION_PER_NODE = 1_200_000_000;

export function createWorkloads(network: Connectivity, has: HasFeature,
  policy: (state: GameState, feature: Policy) => boolean) {
  let sample: ModulePerformance;
  const linked = (a: LayoutModule, b: LayoutModule) => Number.isFinite(network.dataDistance(a, b));
  const online = (m: LayoutModule) => sample.power[m.index]! >= HW_TUNING.memory.minPowerFactor;
  const withTag = (tag: string) => sample.layout.filter((m) => m.def.tags.includes(tag) && online(m));
  const withId = (id: string) => sample.layout.filter((m) => m.defId === id && online(m));

  /** How much of the hardware's useful compute this task can actually use. */
  function rate(state: GameState, task: TaskDef) {
    const tagged = (...tags: string[]) => tags.some((tag) => task.tags.includes(tag));
    const computes = sample.layout.filter((m) =>
      sample.compute[m.index]! > 0 && !m.def.tags.includes('dedicated-compute'));
    const switches = has(state, 'ch6-optical-transport') && tagged('PHOTONIC', 'PARALLEL', 'NETWORK')
      ? withTag('optical') : [];
    const converters = withTag('conversion');
    const verified = policy(state, 'ch6-cim-precision');

    function factor(m: LayoutModule) {
      let k = 1;
      if (switches.some((s) => linked(m, s))) {
        const bandwidth = converters.filter((c) => linked(m, c))
          .reduce((sum, c) => sum + c.stats.bandwidth! * sample.power[c.index]!, 0);
        const nodes = computes.filter((peer) => linked(m, peer)).length;
        k *= 1 + 0.5 * Math.min(1, bandwidth / (nodes * CONVERSION_PER_NODE));
      }
      if (m.def.tags.includes('cim') && has(state, 'ch6-cim-precision')) {
        if (tagged('MATRIX', 'CIM')) k *= verified ? 1.25 : 1.6;
        // Unverified analog drift forces high-precision work to be redone.
        if (tagged('HIGH-PRECISION') && !verified) k *= 0.35;
      }
      if (m.def.tags.includes('neuromorphic') && has(state, 'ch6-neuromorphic-workloads')) {
        if (!tagged('NEUROMORPHIC', 'EVENT', 'INFERENCE')) k *= 0.3;
        else if (withId('ch6-event-router').some((router) => linked(m, router))) k *= 2.5;
      }
      if (m.def.tags.includes('wafer-scale') && has(state, 'ch6-wafer-yield')) {
        const repaired = withId('ch6-wafer-router').some((router) => linked(m, router));
        k *= (repaired ? 0.95 : 0.65) * (tagged('WAFER-SCALE') ? 1.4 : 1);
      }
      if (m.def.tags.includes('superconducting') && has(state, 'ch6-cryogenic-logic')) {
        k *= withTag('cryogenic').some((cooler) => footprintDistance(cooler, m) <= (cooler.stats.coolingRadius ?? 0))
          ? 3 : 0.2;
      }
      return k;
    }

    let total = 0;
    let useful = 0;
    for (const m of computes) {
      total += sample.compute[m.index]!;
      useful += sample.compute[m.index]! * factor(m);
    }
    let result = total > 0 ? useful / total : 1;
    if (policy(state, 'architecture-scheduler')) {
      const { primary, supports } = readChapter(state)!;
      const mixed = new Set(computes.map(({ def }) => architectureOf(def))
        .filter((kind) => kind && (kind === primary || supports.includes(kind)))).size;
      // Dispatch overhead only pays off when chosen architectures share the rack.
      result *= 0.95 + 0.1 * Math.max(0, mixed - 1);
    }
    // Moving work to a remote site adds latency.
    if (policy(state, 'ch6-site-energy-routing') && tagged('LOW-LATENCY', 'CONTROL') &&
        withId('ch6-global-orchestrator').length) result *= 0.8;
    return result;
  }

  return {
    observe(sampled: ModulePerformance) { sample = sampled; },
    rate,
  };
}
