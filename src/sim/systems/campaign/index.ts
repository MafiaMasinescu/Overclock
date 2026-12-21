import type { Content, GenerationGoalDef, ModuleDef } from '../../../content/schema';
import { findEraByYear } from '../../clock';
import type { CommandHandler, CommandResult } from '../../commands';
import type { SimContent, SimEra } from '../../content';
import type { GameState } from '../../state';
import { record, requireSave } from '../../save-validation';
import type { SimContext, SimSystem } from '../../systems';
import type { BenchmarkState } from '../benchmark';
import { markHardwareDirty } from '../hardware';
import type { HardwareState } from '../hardware';
import { HW_TUNING, salvageValue } from '../hardware/tuning';
import { netLiquidity } from '../economy';
import { readResearchState } from '../research';
import { readTaskState } from '../tasks';
import { captureChapterStart, ensureCampaignState, MUSEUM_LIMIT, playerEraId, readCampaignState } from './state';
import type { Compatibility, ModuleAction, MuseumEntry, PendingTransition, TransitionModule } from './state';
import { validateCampaignSave } from './validate-save';

export { playerEraId, readCampaignState, syncCampaignToEra } from './state';
export type { CampaignState, MuseumEntry, PendingTransition, TransitionModule } from './state';
export type CampaignContent = SimContent & Pick<Content, 'goals'>;

const OK: CommandResult = { ok: true };
const fail = (error: string): CommandResult => ({ ok: false, error });

function hardwareOf(state: GameState): HardwareState | undefined {
  return state.systems.hardware as HardwareState | undefined;
}

function museumEntry(state: GameState, eraId: string): MuseumEntry {
  const hardware = hardwareOf(state);
  return {
    eraId,
    year: state.calendar.year,
    modules: hardware?.modules.map((module) => ({ ...module })) ?? [],
    metrics: {
      usefulFlops: hardware?.metrics.usefulFlops ?? 0,
      powerDemandW: hardware?.metrics.powerDemandW ?? 0,
      maxTempC: hardware?.metrics.maxTempC ?? 0,
      cash: state.resources.cash,
    },
  };
}

export function createCampaignSystem(
  content: CampaignContent,
  reconcileLayout?: (state: GameState, ctx: SimContext) => void,
  options: {
    canFinish?: (state: GameState) => boolean;
    salvageFactor?: (state: GameState) => number;
    retrofitCostFactor?: (state: GameState) => number;
  } = {},
): SimSystem & { compatibility(state: GameState, def: ModuleDef): Compatibility } {
  const eraIndex = new Map(content.eras.map(({ id }, index) => [id, index]));
  const goals = new Map(content.goals?.map((goal) => [goal.eraId, goal]));
  const modules = new Map(content.modules?.map((def) => [def.id, def]));
  const tasks = new Map(content.tasks?.map((def) => [def.id, def]));
  const obsoleteSince = new Map<string, number>();
  for (const [index, era] of content.eras.entries()) {
    for (const id of goals.get(era.id)?.obsolete ?? []) {
      if (!obsoleteSince.has(id)) obsoleteSince.set(id, index + 1);
    }
  }

  function goalMet(state: GameState, index: number, goal?: GenerationGoalDef): boolean {
    const era = content.eras[index]!;
    if (era.chapter === 8 && state.calendar.year <= era.endYear) return false;
    if (index === content.eras.length - 1 && options.canFinish?.(state) === false) return false;
    if (!goal) return state.calendar.year > era.endYear;

    const research = readResearchState(state).completed;
    const certified = (state.systems.benchmark as BenchmarkState | undefined)?.certified ?? [];
    const completed = readTaskState(state)?.completed ?? [];
    return (goal.research ?? []).every((id) => research.includes(id)) &&
      (!goal.anyResearch || goal.anyResearch.some((id) => research.includes(id))) &&
      (goal.certifications ?? []).every((id) => certified.includes(id)) &&
      (goal.benchmarks ?? []).every(({ id }) => certified.includes(id)) &&
      (goal.completedTaskTags ?? []).every((tag) => completed.some((id) => tasks.get(id)?.tags.includes(tag))) &&
      (goal.minCash === undefined || netLiquidity(state) >= goal.minCash) &&
      (goal.minReputation === undefined || state.resources.reputation >= goal.minReputation);
  }

  function classify(def: ModuleDef | undefined, goal: GenerationGoalDef | undefined, target: SimEra | undefined): Compatibility {
    if (!def || !target) return 'compatible';
    const next = eraIndex.get(target.id)!;
    const introduced = eraIndex.get(def.era) ?? next;
    const obsoleteByTag = def.tags.some((tag) => {
      if (!tag.startsWith('obsolete-by:')) return false;
      const obsoleteEra = eraIndex.get(tag.slice('obsolete-by:'.length));
      return obsoleteEra !== undefined && obsoleteEra <= next;
    });
    if (obsoleteByTag || next >= (obsoleteSince.get(def.id) ?? Infinity) ||
      next - introduced > (target.obsoleteAfterGenerations ?? 4)) return 'obsolete';
    return goal?.retrofit?.includes(def.id) ? 'retrofit' : 'compatible';
  }

  function plan(state: GameState, index: number, previous: PendingTransition | null): PendingTransition {
    const from = content.eras[index]!;
    const to = content.eras[index + 1];
    const goal = goals.get(from.id);
    const choices = new Map(previous?.modules.map(({ uid, choice }) => [uid, choice]));
    // Keep hardware in place by default and reserve the goal's minimum cash.
    let budget = netLiquidity(state) - (goal?.minCash ?? 0);
    const salvageFactor = options.salvageFactor?.(state) ?? 1;
    const retrofitCostFactor = options.retrofitCostFactor?.(state) ?? 1;
    const entries = (hardwareOf(state)?.modules ?? []).map<TransitionModule>(({ uid, defId }) => {
      const def = modules.get(defId);
      const classification = classify(def, goal, to);
      return {
        uid, defId, classification,
        retrofitCost: classification === 'retrofit' ? (def?.cost ?? 0) * HW_TUNING.retrofitRate * retrofitCostFactor : 0,
        salvageRefund: salvageValue((def?.cost ?? 0) * salvageFactor),
        choice: choices.get(uid) ?? null,
        recommended: 'keep',
      };
    });
    for (const entry of entries) {
      if (entry.choice === 'retrofit') budget -= entry.retrofitCost;
      if (entry.choice === 'salvage') budget += entry.salvageRefund;
    }
    for (const entry of entries) {
      if (entry.choice === null && entry.classification === 'retrofit' && entry.retrofitCost <= budget) {
        entry.recommended = 'retrofit';
        budget -= entry.retrofitCost;
      }
    }
    return { fromEraId: from.id, toEraId: to?.id ?? null, modules: entries };
  }

  function updateLag(state: GameState): void {
    const campaign = ensureCampaignState(state);
    campaign.lagYears = eraIndex.get(state.calendar.eraId)! - eraIndex.get(campaign.playerEraId)!;
  }

  function choose(action: ModuleAction): CommandHandler {
    return (state, { uid }) => {
      const previous = readCampaignState(state)?.pending;
      if (!previous) return fail('no pending transition');
      const campaign = ensureCampaignState(state);
      const index = eraIndex.get(campaign.playerEraId)!;
      const pending = plan(state, index, previous);
      const entry = pending.modules.find((module) => module.uid === uid);
      if (!entry) return fail('unknown placed module');
      if (action === 'retrofit' && entry.classification !== 'retrofit') return fail('module cannot be retrofitted');
      entry.choice = action;
      campaign.pending = plan(state, index, pending);
      return OK;
    };
  }

  const advance: CommandHandler = (state, _cmd, ctx) => {
    const previous = readCampaignState(state)?.pending;
    if (!previous) return fail('no pending transition');
    const campaign = ensureCampaignState(state);
    const index = eraIndex.get(campaign.playerEraId)!;
    const from = content.eras[index]!;
    const to = content.eras[index + 1];
    if (!goalMet(state, index, goals.get(from.id))) return fail('generation goal is no longer met');

    const pending = plan(state, index, previous);
    const classified = pending.modules.map((entry) => ({ ...entry, action: entry.choice ?? entry.recommended }));
    const cashDelta = classified.reduce((delta, entry) =>
      delta + (entry.action === 'salvage' ? entry.salvageRefund : entry.action === 'retrofit' ? -entry.retrofitCost : 0), 0);
    const cash = state.resources.cash + cashDelta;
    if (!Number.isFinite(cash) || (cashDelta < 0 && cash < 0)) return fail('cannot afford transition plan');

    const snapshot = museumEntry(state, from.id);
    campaign.museum.push(snapshot);
    if (campaign.museum.length > MUSEUM_LIMIT) campaign.museum.shift();

    state.resources.cash = cash;
    ctx.recordCashFlow?.({ spent: classified.reduce((sum, entry) =>
      sum + (entry.action === 'retrofit' ? entry.retrofitCost : 0), 0) });
    const salvaged = new Set(classified.filter(({ action }) => action === 'salvage').map(({ uid }) => uid));
    const hardware = hardwareOf(state);
    campaign.retrofitted = classified.filter(({ action }) => action === 'retrofit').map(({ uid }) => uid);
    campaign.transitions += 1;
    campaign.pending = null;
    campaign.playerEraId = to?.id ?? from.id;
    campaign.finished = to === undefined;
    updateLag(state);
    if (hardware) {
      if (salvaged.size > 0) hardware.modules = hardware.modules.filter(({ uid }) => !salvaged.has(uid));
      markHardwareDirty(state);
      if (salvaged.size > 0) reconcileLayout?.(state, ctx);
    }

    ctx.emit('campaign/transition', { fromEraId: from.id, toEraId: pending.toEraId, modules: classified, cashDelta });
    if (to?.chapter !== from.chapter) {
      ctx.emit('campaign/chapter-complete', { chapter: from.chapter, eraId: from.id, nextEraId: pending.toEraId });
    }
    if (campaign.finished) {
      ctx.emit('campaign/finished', {
        eraId: from.id, year: snapshot.year, ...state.resources, usefulFlops: snapshot.metrics.usefulFlops,
        transitions: campaign.transitions, museumEntries: campaign.museum.length, simSeconds: state.simSeconds,
      });
    }
    return OK;
  };

  return {
    id: 'campaign',
    afterUpdate(state) {
      const index = eraIndex.get(playerEraId(state));
      if (index !== undefined) captureChapterStart(state, content.eras[index]!.chapter);
    },
    compatibility(state, def) {
      const current = eraIndex.get(playerEraId(state));
      if (current === undefined || current === 0) return 'compatible';
      const previous = content.eras[current - 1]!;
      return classify(def, goals.get(previous.id), content.eras[current]);
    },
    commands: {
      'campaign/advance': advance,
      'campaign/keep': choose('keep'),
      'campaign/retrofit': choose('retrofit'),
      'campaign/salvage': choose('salvage'),
    },
    validateSave(state, validateCheckpoint) {
      validateCampaignSave(state, eraIndex, modules);
      const saved = readCampaignState(state);
      if (saved?.chapterStart === undefined) return;
      const checkpoint = record(saved.chapterStart, 'campaign.chapterStart');
      const snapshot = validateCheckpoint(checkpoint.state);
      const entry = readCampaignState(snapshot);
      requireSave(entry && snapshot.seed === state.seed && snapshot.tick <= state.tick &&
        entry.transitions <= saved.transitions && checkpoint.chapter === content.eras[eraIndex.get(entry.playerEraId)!]?.chapter &&
        checkpoint.chapter === content.eras[eraIndex.get(saved.playerEraId)!]?.chapter, 'campaign.chapterStart');
    },
    step(state, ctx) {
      const campaign = ensureCampaignState(state);
      if (state.calendar.overdue) {
        const era = findEraByYear(content.eras, state.calendar.year);
        if (era) {
          state.calendar.eraId = era.id;
          state.calendar.overdue = false;
          ctx.emit('campaign/calendar-era', { eraId: era.id, year: state.calendar.year });
        }
      }
      updateLag(state);
      if (campaign.finished) return;
      const index = eraIndex.get(campaign.playerEraId)!;
      if (campaign.pending) {
        campaign.pending = plan(state, index, campaign.pending);
      } else if (goalMet(state, index, goals.get(campaign.playerEraId))) {
        const pending = plan(state, index, null);
        campaign.pending = pending;
        ctx.emit('campaign/goal-met', { fromEraId: pending.fromEraId, toEraId: pending.toEraId });
      }
    },
  };
}
