import type { TaskDef } from '../../../content/schema';
import type { CommandHandler } from '../../commands';
import type { SimContent } from '../../content';
import { finite, integer, record, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { playerEraId, readCampaignState } from '../campaign/state';
import { readDevState } from '../dev';
import type { HardwareState } from '../hardware';
import { readTaskState } from '../tasks';
import type { TasksState } from '../tasks';
import { readQuantumState } from '../quantum';
import { isValidInEra } from '../tasks/offers';
import { isRecovery, updateBoard } from './recovery';

export { isRecovery } from './recovery';

export type EconomyDifficulty = 'normal' | 'relaxed';

export const ECONOMY_TUNING = {
  graceSec: 120,
  interestPerMin: 0.01,
  /** One credit line, due ten simulated minutes after its first draw. Top-ups keep that date. */
  loanTermSec: 600,
  loanBase: 1_600,
  loanPerEra: 800,
  loanPerRep: 0.1,
  loanMaxRep: 20,
  repDriftPerMinPerYear: 0.25,
  recoveryBonusSec: 180,
  recoveryResearchFactor: 1.5,
  relaxedDeadlineFactor: 1.5,
  energyByChapter: { 0: { basePerKwh: 0.04, inflationPerYear: 0.025 } },
};

export interface EconomyState {
  difficulty: EconomyDifficulty;
  loanPrincipal: number;
  loanInterest: number;
  loanDueAt?: number;
  billElapsedSec: number;
  operatingBill: number;
  energyPricePerKwh: number;
  negativeSince: number | null;
  restricted: boolean;
  gameOver: boolean;
  bankruptcies?: number;
  restartFromChapterStart?: boolean;
  lagYears: number;
  offerPayFactor: number;
  recoveryBonusUntil: number;
}

export function readEconomyState(state: GameState): Readonly<EconomyState> | undefined {
  return state.systems.economy as EconomyState | undefined;
}

export function initEconomy(state: GameState, difficulty: EconomyDifficulty = 'normal'): EconomyState {
  return (state.systems.economy ??= {
    difficulty, loanPrincipal: 0, loanInterest: 0, billElapsedSec: 0, operatingBill: 0, energyPricePerKwh: 0,
    negativeSince: null, restricted: false, gameOver: false, bankruptcies: 0,
    lagYears: 0, offerPayFactor: 1, recoveryBonusUntil: 0,
  }) as EconomyState;
}

export function netLiquidity(state: GameState): number {
  const econ = readEconomyState(state);
  return state.resources.cash - (econ?.loanPrincipal ?? 0) - (econ?.loanInterest ?? 0);
}

export function economyStopped(state: GameState): boolean {
  const econ = readEconomyState(state);
  return !!(econ?.gameOver || econ?.restartFromChapterStart);
}

export function recoveryCompleted(state: GameState, ctx: SimContext, task: TaskDef): void {
  if (!isRecovery(task)) return;
  const econ = initEconomy(state);
  econ.recoveryBonusUntil = state.simSeconds + ECONOMY_TUNING.recoveryBonusSec;
  ctx.emit('econ/recovery-bonus', { taskId: task.id, until: econ.recoveryBonusUntil });
}

export function economyResearchFactor(state: GameState): number {
  const econ = readEconomyState(state);
  const recovery = (econ?.recoveryBonusUntil ?? 0) > state.simSeconds ? ECONOMY_TUNING.recoveryResearchFactor : 1;
  return economyProductionFactor(state) * recovery;
}

function economyProductionFactor(state: GameState): number {
  return readEconomyState(state)?.restricted && state.resources.cash < 0 && !readDevState(state)?.infiniteMoney ? 0.5 : 1;
}

interface EnergyTariff {
  basePerKwh: number;
  inflationPerYear: number;
}

export interface EconomyOptions {
  difficulty?: EconomyDifficulty;
  graceSec?: number;
  energyByChapter?: Readonly<Record<number, EnergyTariff>>;
  unlockRecoveryGrants?: (state: GameState) => boolean;
}

export function createEconomySystem(content: SimContent, options: EconomyOptions = {}):
SimSystem & { restrictRegularOffers(state: GameState): boolean } {
  const tuning = ECONOMY_TUNING;
  const tariffs: Readonly<Record<number, EnergyTariff | undefined>> = options.energyByChapter ?? tuning.energyByChapter;
  const graceSec = options.graceSec ?? tuning.graceSec;
  const eras = new Map(content.eras.map((era) => [era.id, era]));
  const eraIndex = new Map(content.eras.map(({ id }, index) => [id, index]));
  const chapterStart = new Map<number, number>();
  for (const { chapter, startYear } of content.eras) {
    if (!chapterStart.has(chapter)) chapterStart.set(chapter, startYear);
  }
  const upkeep = new Map(content.modules?.map((def) => [def.id, def.upkeepPerMin]));
  const defs = new Map(content.tasks?.map((def) => [def.id, def]));
  const recovery = [...defs.values()].filter(isRecovery);
  const getEconomy = (state: GameState) => initEconomy(state, options.difficulty);

  function restrictRegularOffers(state: GameState): boolean {
    if (!readEconomyState(state)?.restricted) return false;
    const eraId = playerEraId(state);
    const era = eras.get(eraId);
    const tasks = readTaskState(state);
    // Keep an income route when sponsors are exhausted or the debt came due in a later chapter.
    return !!(era && tariffs[era.chapter] && recovery.some((def) => isValidInEra(def, eraId, eraIndex) &&
      !tasks?.refused.includes(def.id) && !tasks?.completed.includes(def.id)));
  }

  const takeLoan: CommandHandler = (state, { amount }, ctx) => {
    const econ = getEconomy(state);
    const eraId = playerEraId(state);
    const era = eras.get(eraId);
    if (economyStopped(state) || !era || !tariffs[era.chapter]) return { ok: false, error: 'loans unavailable' };
    const rep = Math.min(tuning.loanMaxRep, Math.max(0, state.resources.reputation));
    const cap = (tuning.loanBase + (eraIndex.get(eraId) ?? 0) * tuning.loanPerEra) * (1 + rep * tuning.loanPerRep);
    if (!positive(amount) || econ.loanPrincipal + econ.loanInterest + amount > cap ||
      !Number.isFinite(state.resources.cash + amount)) return { ok: false, error: 'invalid loan amount' };
    econ.loanPrincipal += amount;
    econ.loanDueAt ??= state.simSeconds + tuning.loanTermSec;
    state.resources.cash += amount;
    ctx.recordCashFlow?.({ extraGrants: amount });
    updateBankruptcy(state, ctx, econ, graceSec);
    ctx.emit('econ/loan-taken', { amount, cap });
    return { ok: true };
  };

  const repay: CommandHandler = (state, { amount }, ctx) => {
    const econ = getEconomy(state);
    const owed = econ.loanPrincipal + econ.loanInterest;
    if (economyStopped(state) || !positive(amount) || amount > owed || amount > state.resources.cash) {
      return { ok: false, error: 'invalid repayment amount' };
    }
    state.resources.cash -= amount;
    ctx.recordCashFlow?.({ spent: amount });
    const interest = Math.min(econ.loanInterest, amount);
    econ.loanInterest -= interest;
    econ.loanPrincipal = amount === owed ? 0 : Math.max(0, econ.loanPrincipal - (amount - interest));
    if (amount === owed) delete econ.loanDueAt;
    ctx.emit('econ/loan-repaid', { amount, remaining: econ.loanPrincipal + econ.loanInterest });
    return { ok: true };
  };

  const restartChapter: CommandHandler = (state, _cmd, ctx) => {
    const econ = readEconomyState(state);
    const checkpoint = readCampaignState(state)?.chapterStart;
    if (!econ?.restartFromChapterStart || !checkpoint) return { ok: false, error: 'chapter restart unavailable' };
    const entry = structuredClone(checkpoint.state);
    // Keep the run's dev marking and the bankruptcy across the rollback.
    entry.flags = { ...entry.flags, ...state.flags };
    Object.assign(state, entry);
    delete state.pendingMs;
    state.paused = false;
    const restored = getEconomy(state);
    restored.bankruptcies = econ.bankruptcies ?? 1;
    delete restored.restartFromChapterStart;
    ctx.emit('econ/chapter-restarted', { chapter: checkpoint.chapter, bankruptcies: restored.bankruptcies });
    return { ok: true };
  };

  return {
    id: 'economy',
    restrictRegularOffers,
    commands: { 'econ/takeLoan': takeLoan, 'econ/repay': repay, 'econ/restartChapter': restartChapter },
    validateSave: validateEconomy,
    offCalendar: economyStopped,
    step(state, ctx, dt) {
      const era = eras.get(playerEraId(state));
      if (!era) return;
      const tariff = tariffs[era.chapter];
      const econ = getEconomy(state);
      if (economyStopped(state)) {
        state.paused = true;
        return;
      }

      const infiniteMoney = readDevState(state)?.infiniteMoney === true;
      const minutes = dt / 60;
      const campaign = readCampaignState(state);
      const lag = tariff && !campaign?.finished ? Math.max(0, campaign?.lagYears ?? 0) : 0;
      const yearsPenalized = Math.min(4, lag);
      let loanMatured = false;
      if (econ.loanPrincipal > 0 || econ.loanInterest > 0) {
        // Legacy loans receive a term from the first update after loading.
        const due = econ.loanDueAt ??= state.simSeconds - dt + tuning.loanTermSec;
        const accrualSec = Math.max(0, Math.min(dt, due - (state.simSeconds - dt)));
        econ.loanInterest += econ.loanPrincipal * tuning.interestPerMin * accrualSec / 60;
        if (state.simSeconds >= due) {
          const amount = econ.loanPrincipal + econ.loanInterest;
          state.resources.cash -= amount;
          ctx.recordCashFlow?.({ spent: amount });
          econ.loanPrincipal = econ.loanInterest = 0;
          delete econ.loanDueAt;
          loanMatured = true;
          ctx.emit('econ/loan-matured', { amount });
        }
      }
      if (tariff) {
        const years = Math.max(0, state.calendar.year - chapterStart.get(era.chapter)!);
        econ.energyPricePerKwh = tariff.basePerKwh * (1 + tariff.inflationPerYear) ** years;
        const hardware = state.systems.hardware as HardwareState | undefined;
        let upkeepPerMin = 0;
        const quantum = readQuantumState(state);
        for (const { defId } of hardware?.modules ?? []) upkeepPerMin += upkeep.get(defId) ?? 0;
        for (const { defId } of quantum?.grid.modules ?? []) upkeepPerMin += upkeep.get(defId) ?? 0;
        const demandW = (hardware?.metrics.powerDemandW ?? 0) +
          (quantum ? quantum.metrics.powerDemandW * quantum.metrics.powerFraction : 0);
        const kwh = demandW / 1_000 * (minutes / 60);
        if (!infiniteMoney) econ.operatingBill += upkeepPerMin * minutes + kwh * econ.energyPricePerKwh;
        econ.billElapsedSec += dt;
        if (econ.billElapsedSec >= 60 - 1e-8) {
          state.resources.cash -= econ.operatingBill;
          ctx.recordCashFlow?.({ spent: econ.operatingBill });
          econ.operatingBill = 0;
          econ.billElapsedSec = Math.max(0, econ.billElapsedSec - 60);
          if (yearsPenalized > 0) {
            state.resources.reputation = Math.max(0, state.resources.reputation - yearsPenalized * tuning.repDriftPerMinPerYear);
          }
        }
      } else {
        econ.energyPricePerKwh = 0;
      }
      if (tariff || loanMatured || econ.negativeSince !== null || state.resources.cash >= 0) {
        updateBankruptcy(state, ctx, econ, graceSec);
      }
      if (economyStopped(state)) return;

      econ.offerPayFactor = (10 - yearsPenalized) / 10;
      if (lag > 0 && econ.lagYears === 0) ctx.emit('econ/gap-warning', { lagYears: lag, payFactor: econ.offerPayFactor });
      if (lag === 0 && econ.lagYears > 0) ctx.emit('econ/gap-closed');
      econ.lagYears = lag;

      const tasks = readTaskState(state) as TasksState | undefined;
      if (tasks) {
        const factor = economyProductionFactor(state);
        if (factor === 1) delete tasks.productionFactor;
        else tasks.productionFactor = factor;
      }
      const recoveryAvailable = (!!tariff && (lag > 0 || econ.restricted)) ||
        (!!options.unlockRecoveryGrants?.(state) && !campaign?.finished && !campaign?.pending &&
          state.calendar.year >= era.endYear);
      updateBoard(state, ctx, defs, eraIndex, recovery, recoveryAvailable, restrictRegularOffers(state), econ.offerPayFactor);
    },
  };
}

function updateBankruptcy(state: GameState, ctx: SimContext, econ: EconomyState, graceSec: number): void {
  if (state.resources.cash >= 0 || readDevState(state)?.infiniteMoney) {
    econ.negativeSince = null;
    if (econ.restricted) {
      econ.restricted = false;
      const tasks = readTaskState(state) as TasksState | undefined;
      if (tasks) delete tasks.productionFactor;
      ctx.emit('econ/solvent');
    }
    return;
  }

  econ.negativeSince ??= state.simSeconds;
  if (economyStopped(state) || econ.restricted || state.simSeconds - econ.negativeSince <= graceSec + 1e-8) return;
  econ.bankruptcies = (econ.bankruptcies ?? 0) + 1;
  if (econ.difficulty === 'relaxed') {
    econ.restricted = true;
    ctx.emit('econ/restricted');
  } else {
    state.paused = true;
    const checkpoint = readCampaignState(state)?.chapterStart;
    if (econ.bankruptcies === 1 && checkpoint) {
      econ.restartFromChapterStart = true;
      ctx.emit('econ/bankruptcy', { restartFromChapterStart: true, chapter: checkpoint.chapter, bankruptcies: 1 });
    } else {
      econ.gameOver = true;
      ctx.emit('econ/game-over', { eraId: playerEraId(state), bankruptcies: econ.bankruptcies });
    }
  }
}

function positive(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
}

function validateEconomy(state: GameState): void {
  if (!Object.hasOwn(state.systems, 'economy')) return;
  const econ = record(state.systems.economy, 'economy');
  requireSave(econ.difficulty === 'normal' || econ.difficulty === 'relaxed', 'economy.difficulty');
  for (const key of ['loanPrincipal', 'loanInterest', 'operatingBill', 'energyPricePerKwh', 'recoveryBonusUntil']) {
    finite(econ[key], `economy.${key}`, 0);
  }
  finite(econ.billElapsedSec, 'economy.billElapsedSec', 0, 60);
  if (econ.negativeSince !== null) finite(econ.negativeSince, 'economy.negativeSince', 0, state.simSeconds);
  for (const key of ['restricted', 'gameOver']) {
    requireSave(typeof econ[key] === 'boolean', `economy.${key}`);
  }
  if (econ.loanDueAt !== undefined) finite(econ.loanDueAt, 'economy.loanDueAt', 0);
  if (econ.bankruptcies !== undefined) integer(econ.bankruptcies, 'economy.bankruptcies');
  if (econ.restartFromChapterStart !== undefined) {
    requireSave(econ.restartFromChapterStart === true && !econ.gameOver && econ.bankruptcies === 1 &&
      econ.difficulty === 'normal' && readCampaignState(state)?.chapterStart, 'economy.restartFromChapterStart');
  }
  integer(econ.lagYears, 'economy.lagYears');
  finite(econ.offerPayFactor, 'economy.offerPayFactor', 0.6, 1);
  if (econ.restartFromLastTransition !== undefined) {
    if (econ.gameOver && econ.bankruptcies === undefined) econ.bankruptcies = 1;
    delete econ.restartFromLastTransition;
  }
}
