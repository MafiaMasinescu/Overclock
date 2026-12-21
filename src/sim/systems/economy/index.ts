import type { TaskDef } from '../../../content/schema';
import type { CommandHandler } from '../../commands';
import type { SimContent } from '../../content';
import { finite, integer, record, requireSave } from '../../save-validation';
import type { GameState } from '../../state';
import type { SimContext, SimSystem } from '../../systems';
import { playerEraId, readCampaignState } from '../campaign';
import { readDevState } from '../dev';
import type { HardwareState } from '../hardware';
import { readTaskState } from '../tasks';
import type { TasksState } from '../tasks';
import { isRecovery, updateBoard } from './recovery';

export { isRecovery } from './recovery';

export type EconomyDifficulty = 'normal' | 'relaxed';

export const ECONOMY_TUNING = {
  graceSec: 120,
  interestPerMin: 0.01,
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
  billElapsedSec: number;
  operatingBill: number;
  energyPricePerKwh: number;
  negativeSince: number | null;
  restricted: boolean;
  gameOver: boolean;
  restartFromLastTransition: boolean;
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
    negativeSince: null, restricted: false, gameOver: false, restartFromLastTransition: false,
    lagYears: 0, offerPayFactor: 1, recoveryBonusUntil: 0,
  }) as EconomyState;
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
}

export function createEconomySystem(content: SimContent, options: EconomyOptions = {}): SimSystem {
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

  const takeLoan: CommandHandler = (state, { amount }, ctx) => {
    const econ = getEconomy(state);
    const eraId = playerEraId(state);
    const era = eras.get(eraId);
    if (econ.gameOver || !era || !tariffs[era.chapter]) return { ok: false, error: 'loans unavailable' };
    const rep = Math.min(tuning.loanMaxRep, Math.max(0, state.resources.reputation));
    const cap = (tuning.loanBase + (eraIndex.get(eraId) ?? 0) * tuning.loanPerEra) * (1 + rep * tuning.loanPerRep);
    if (!positive(amount) || econ.loanPrincipal + econ.loanInterest + amount > cap ||
      !Number.isFinite(state.resources.cash + amount)) return { ok: false, error: 'invalid loan amount' };
    econ.loanPrincipal += amount;
    state.resources.cash += amount;
    updateBankruptcy(state, ctx, econ, graceSec);
    ctx.emit('econ/loan-taken', { amount, cap });
    return { ok: true };
  };

  const repay: CommandHandler = (state, { amount }, ctx) => {
    const econ = getEconomy(state);
    const owed = econ.loanPrincipal + econ.loanInterest;
    if (econ.gameOver || !positive(amount) || amount > owed || amount > state.resources.cash) {
      return { ok: false, error: 'invalid repayment amount' };
    }
    state.resources.cash -= amount;
    const interest = Math.min(econ.loanInterest, amount);
    econ.loanInterest -= interest;
    econ.loanPrincipal = amount === owed ? 0 : Math.max(0, econ.loanPrincipal - (amount - interest));
    ctx.emit('econ/loan-repaid', { amount, remaining: econ.loanPrincipal + econ.loanInterest });
    return { ok: true };
  };

  return {
    id: 'economy',
    commands: { 'econ/takeLoan': takeLoan, 'econ/repay': repay },
    validateSave: validateEconomy,
    offCalendar: (state) => readEconomyState(state)?.gameOver === true,
    step(state, ctx, dt) {
      const era = eras.get(playerEraId(state));
      if (!era) return;
      const tariff = tariffs[era.chapter];
      const econ = getEconomy(state);
      if (econ.gameOver) return;

      const infiniteMoney = readDevState(state)?.infiniteMoney === true;
      const minutes = dt / 60;
      const campaign = readCampaignState(state);
      const lag = tariff && !campaign?.finished ? Math.max(0, campaign?.lagYears ?? 0) : 0;
      const yearsPenalized = Math.min(4, lag);
      if (!infiniteMoney) econ.loanInterest += econ.loanPrincipal * tuning.interestPerMin * minutes;
      if (tariff) {
        const years = Math.max(0, state.calendar.year - chapterStart.get(era.chapter)!);
        econ.energyPricePerKwh = tariff.basePerKwh * (1 + tariff.inflationPerYear) ** years;
        const hardware = state.systems.hardware as HardwareState | undefined;
        let upkeepPerMin = 0;
        for (const { defId } of hardware?.modules ?? []) upkeepPerMin += upkeep.get(defId) ?? 0;
        const kwh = (hardware?.metrics.powerDemandW ?? 0) / 1_000 * (minutes / 60);
        if (!infiniteMoney) econ.operatingBill += upkeepPerMin * minutes + kwh * econ.energyPricePerKwh;
        econ.billElapsedSec += dt;
        if (econ.billElapsedSec >= 60 - 1e-8) {
          state.resources.cash -= econ.operatingBill;
          econ.operatingBill = 0;
          econ.billElapsedSec = Math.max(0, econ.billElapsedSec - 60);
          if (yearsPenalized > 0) {
            state.resources.reputation = Math.max(0, state.resources.reputation - yearsPenalized * tuning.repDriftPerMinPerYear);
          }
        }
      } else {
        econ.energyPricePerKwh = 0;
      }
      if (tariff || state.resources.cash >= 0) updateBankruptcy(state, ctx, econ, graceSec);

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
      const recoveryAvailable = !!tariff && !econ.gameOver && (lag > 0 || econ.restricted);
      updateBoard(state, ctx, defs, eraIndex, recovery, recoveryAvailable, econ.restricted, econ.offerPayFactor);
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
  if (econ.gameOver || econ.restricted || state.simSeconds - econ.negativeSince <= graceSec + 1e-8) return;
  if (econ.difficulty === 'relaxed') {
    econ.restricted = true;
    ctx.emit('econ/restricted');
  } else {
    econ.gameOver = true;
    econ.restartFromLastTransition = true;
    state.paused = true;
    ctx.emit('econ/game-over', {
      restartFromLastTransition: true,
      eraId: playerEraId(state),
      transitions: readCampaignState(state)?.transitions ?? 0,
    });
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
  for (const key of ['restricted', 'gameOver', 'restartFromLastTransition']) {
    requireSave(typeof econ[key] === 'boolean', `economy.${key}`);
  }
  integer(econ.lagYears, 'economy.lagYears');
  finite(econ.offerPayFactor, 'economy.offerPayFactor', 0.6, 1);
}
