import type { BenchmarkDef, ModuleDef, ModuleStats, TaskDef } from '../../../content/schema';
import type { CommandHandler } from '../../commands';
import type { GameState } from '../../state';
import type { SimSystem } from '../../systems';
import type { BenchmarkState } from '../benchmark';
import { playerEraId } from '../campaign/state';
import { peakGrid } from '../ch4-mechanics/workloads';
import { HW_TUNING, markHardwareDirty, type Connectivity, type HardwareState } from '../hardware';
import type { ModulePerformance, PowerBalance } from '../hardware/physics';
import { readTaskState } from '../tasks';
import {
  architectureOf, ARCHITECTURES, chapter, ID, POLICIES, readChapter, type Architecture, type HasFeature, type Policy,
} from './state';
import { createWorkloads } from './workloads';

const AUDIT_FEE = 400_000;
const REMOTE_SITE_W = 10_000_000;
const FLEX_PAY = 1.25;
const CERTIFICATION: BenchmarkDef = {
  id: 'ch6-post-silicon-certification', durationSec: 60, minAvgUsefulFlops: 14e9, forbidShutdown: true,
};
const MIN_FLOPS_PER_WATT = 1_500;
const fail = (error: string) => ({ ok: false as const, error });

export function createCh6Mechanics(network: Connectivity, inEra: (state: GameState) => boolean, unlocked: HasFeature) {
  const has: HasFeature = (state, feature) => inEra(state) && unlocked(state, feature);
  const policy = (state: GameState, feature: Policy) => readChapter(state)?.policies[feature] === true && has(state, feature);
  const workloads = createWorkloads(network, has, policy);

  const choose = (feature: string, apply: (state: GameState, architecture: Architecture) => string | undefined): CommandHandler =>
    (state, { architecture }) => {
      if (!has(state, feature)) return fail('ch6.error.locked');
      if (typeof architecture !== 'string' || !Object.hasOwn(ARCHITECTURES, architecture)) {
        return fail('ch6.error.architecture');
      }
      const error = apply(state, architecture as Architecture);
      if (error) return fail(error);
      if (state.systems.hardware) markHardwareDirty(state);
      return { ok: true };
    };

  const system: SimSystem = {
    id: ID,
    after: ['hardware'],
    commands: {
      'ch6/choosePrimary': choose('primary-architecture-choice', (state, architecture) => {
        if (readChapter(state)?.primary) return 'ch6.error.primaryChosen';
        chapter(state).primary = architecture;
      }),
      'ch6/addSupport': choose('architecture-support-slots', (state, architecture) => {
        const config = readChapter(state);
        if (!config?.primary) return 'ch6.error.primaryFirst';
        if (architecture === config.primary || config.supports.includes(architecture)) return 'ch6.error.architecture';
        if (config.supports.length === 2) return 'ch6.error.slots';
        config.supports.push(architecture);
      }),
      'ch6/setPolicy': (state, { feature, enabled }) => {
        if (typeof enabled !== 'boolean' || !POLICIES.includes(feature as Policy)) return fail('ch6.error.policy');
        if (!has(state, feature)) return fail('ch6.error.locked');
        chapter(state).policies[feature as Policy] = enabled;
        return { ok: true };
      },
      'ch6/auditScarcity': (state, _cmd, ctx) => {
        if (!has(state, 'scarcity-audit')) return fail('ch6.error.locked');
        const eraId = playerEraId(state);
        if (readChapter(state)?.auditedEra === eraId) return fail('ch6.error.audited');
        const metrics = (state.systems.hardware as HardwareState | undefined)?.metrics;
        if (!metrics?.powerDemandW || metrics.powerDemandW > metrics.powerSupplyW * 0.88) return fail('ch6.error.reserve');
        if (state.resources.cash < AUDIT_FEE) return fail('ch6.error.cash');
        state.resources.cash -= AUDIT_FEE;
        state.resources.reputation += 4;
        chapter(state).auditedEra = eraId;
        ctx.recordCashFlow?.({ spent: AUDIT_FEE });
        return { ok: true };
      },
    },
    step() {},
  };

  function certificationError(state: GameState, id: string): string | undefined {
    if (id === CERTIFICATION.id && (!has(state, 'post-silicon-certification') || !readChapter(state)?.primary)) {
      return 'ch6.error.locked';
    }
  }

  return {
    system,
    benchmarkDefs: [CERTIFICATION],
    benchmarks: {
      startError: certificationError,
      sampleError(state: GameState, id: string) {
        if (id !== CERTIFICATION.id) return;
        const { usefulFlops, powerDemandW } = (state.systems.hardware as HardwareState).metrics;
        return certificationError(state, id) ??
          (usefulFlops < powerDemandW * MIN_FLOPS_PER_WATT ? 'ch6.error.energyPerJob' : undefined);
      },
    },
    observe: (sample: ModulePerformance) => workloads.observe(sample),
    adjustShare: (state: GameState, task: TaskDef, share: number) =>
      inEra(state) && task.id.startsWith('ch6-') && share > 0 ? share * workloads.rate(state, task) : share,
    modifyStats(state: GameState, def: ModuleDef, stats: ModuleStats): ModuleStats {
      const config = readChapter(state);
      const kind = architectureOf(def);
      if (def.chapter !== 6 || !kind || !config?.primary || !has(state, 'primary-architecture-choice')) return stats;
      const factor = kind === config.primary ? 1.2 : config.supports.includes(kind) ? 1 : 0.7;
      const scaled = { ...stats };
      if (stats.compute !== undefined) scaled.compute = stats.compute * factor;
      if (stats.bandwidth !== undefined) scaled.bandwidth = stats.bandwidth * factor;
      return scaled;
    },
    costFactor: (state: GameState, def: ModuleDef) =>
      def.tags.includes('3d') && has(state, 'ch6-3d-bonding-cost') ? 0.92 : 1,
    balancePower(state: GameState, ...[layout, pools, base, demand]: Parameters<PowerBalance>) {
      if (!policy(state, 'ch6-site-energy-routing')) return;
      const supply = base.slice();
      for (const router of layout.filter((m) => m.defId === 'ch6-global-orchestrator')) {
        // A remote site covers shortfalls on any power pool the orchestrator can reach over data.
        let capacity = REMOTE_SITE_W;
        for (const m of layout) {
          const pool = pools[m.index]!;
          if (pool < 0 || !Number.isFinite(network.dataDistance(router, m))) continue;
          const moved = Math.min(capacity, Math.max(0, demand[pool]! - supply[pool]!));
          supply[pool]! += moved;
          capacity -= moved;
        }
      }
      return { supplyW: supply, chargingW: 0 };
    },
    marketFactor(state: GameState, def: TaskDef): number | undefined {
      if (!inEra(state) || !def.id.startsWith('ch6-')) return;
      const certified = def.tags.includes('ENERGY-AWARE') &&
        (state.systems.benchmark as BenchmarkState | undefined)?.certified.includes(CERTIFICATION.id);
      const flexible = policy(state, 'grid-flex-contracts') && def.deadlineSec !== null && def.pay > 0;
      const factor = (certified ? 1.1 : 1) * (flexible ? FLEX_PAY : 1);
      return factor === 1 ? undefined : factor;
    },
    /** A flex contract keeps its terms: the job waits out peak hours while its deadline runs. */
    deferWork: (state: GameState, def: TaskDef) => def.id.startsWith('ch6-') && peakGrid(state) &&
      (readTaskState(state)?.active.find(({ taskId }) => taskId === def.id)?.marketFactor ?? 1) >= FLEX_PAY,
  };
}
