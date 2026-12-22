import type { ResearchDef, ResearchId } from '../../../content/schema';
import { nextFloat } from '../../rng';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { knownIds } from '../../save-validation';
import { makeResearchCommands } from './commands';
import { CHANCE_CAP, chanceFor, ensureResearchState, half, SYSTEM_ID, type ResearchState } from './state';

export { collectModifiers } from './modifiers';
export type { CollectedModifiers } from './modifiers';
export {
  CHANCE_BONUS_PER_FAILURE,
  CHANCE_CAP,
  RESEARCH_SLOTS,
  RESPEC_DELAY_SEC,
  chanceFor,
  readResearchState,
} from './state';
export type { ActiveResearch, RespecJob, RespecRecord, ResearchState } from './state';

interface ResearchOptions {
  retryBonus?: (state: GameState) => number;
  computeFactor?: (state: GameState) => number;
  startError?: (state: GameState, id: string) => string | undefined;
  respecError?: (state: GameState, id: string) => string | undefined;
  onModifiersChanged?: (state: GameState) => void;
}

/** Float tolerance for "progress reached": 0.1 added 200 times is not exactly 20. */
const TIME_EPS = 1e-9;

/**
 * The research system. Receives its definitions as an argument, so the engine's content object shape does not matter.
 * Commands: `research/start`, `research/cancel`, `research/respec`.
 * Events: `research/started`, `research/completed`, `research/failed`, `research/cancelled`,
 * `research/respec-started`, `research/respecced`.
 */
export function createResearchSystem(
  defs: readonly ResearchDef[],
  options: ResearchOptions = {},
): SimSystem {
  const byId = new Map<ResearchId, ResearchDef>();
  for (const def of defs) {
    if (byId.has(def.id)) throw new Error(`duplicate research id: ${def.id}`);
    byId.set(def.id, def);
  }

  return {
    id: SYSTEM_ID,
    validateSave: (state) => {
      const rs = state.systems.research as ResearchState | undefined;
      if (!rs) return;
      const respec = rs.respec ? [rs.respec.id] : [];
      knownIds([...rs.completed, ...rs.active.map((job) => job.id), ...respec], byId, 'research');
    },
    commands: makeResearchCommands(byId, options),
    step(state, ctx, dt) {
      const rs = ensureResearchState(state);

      const computeFactor = rs.computeFactor * (options.computeFactor?.(state) ?? 1);
      const completed = rs.completed.length;
      for (const job of [...rs.active]) {
        const def = byId.get(job.id);
        if (!def) {
          // Only possible when a save refers to content that no longer exists. Drop the job, refund nothing.
          rs.active.splice(rs.active.indexOf(job), 1);
          continue;
        }
        job.progressSec += dt * computeFactor;
        if (job.progressSec < def.timeSec - TIME_EPS) continue;
        rs.active.splice(rs.active.indexOf(job), 1);
        finish(state, ctx, rs, def, options.retryBonus);
      }

      if (rs.completed.length !== completed) options.onModifiersChanged?.(state);
      if (rs.respec) {
        rs.respec.remainingSec -= dt;
        if (rs.respec.remainingSec <= TIME_EPS) {
          const { id } = rs.respec;
          const refund = half(byId.get(id)?.costRD ?? 0);
          state.resources.researchData += refund;
          rs.respec = null;
          ctx.emit('research/respecced', { id, refundRD: refund });
        }
      }
    },
  };
}

/** Completion of one job. Experiments roll with the sim RNG; a failure records Diagnostic Data and refunds nothing. */
function finish(
  state: GameState, ctx: SimContext, rs: ResearchState, def: ResearchDef, retryBonus?: (state: GameState) => number,
): void {
  if (def.successChance < 1) {
    const diagnosticData = rs.diagnosticData[def.id] ?? 0;
    const reserve = rs.diagnosticReserve ?? 0;
    const chance = Math.min(CHANCE_CAP, chanceFor(def, diagnosticData + (reserve > 0 ? 1 : 0)) +
      (diagnosticData > 0 ? retryBonus?.(state) ?? 0 : 0));
    if (reserve > 0) rs.diagnosticReserve = reserve - 1;
    if (nextFloat(state) >= chance) {
      rs.diagnosticData[def.id] = diagnosticData + 1;
      ctx.emit('research/failed', { id: def.id, chance, diagnosticData: diagnosticData + 1 });
      return;
    }
  }
  rs.completed.push(def.id);
  ctx.emit('research/completed', { id: def.id });
}
