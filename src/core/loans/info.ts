import { balance, bankById, banks } from '../../data';
import type { Bank, Loan } from '../../schemas/banks';
import { dayOf } from '../clock';
import type { GameState } from '../state';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
export const gameDay = (state: GameState): number => dayOf(state.clock.gameMs, dayMs());

/** Лимит долга в банке для текущего уровня игрока. */
export const bankLimit = (bank: Bank, state: GameState): number => bank.limitBase + bank.limitPerLevel * (state.level - 1);

/** Сколько уже должен этому банку. */
export const owedTo = (state: GameState, bankId: string): number =>
  state.loans.items.filter((l) => l.bankId === bankId).reduce((s, l) => s + l.principal, 0);

/** Весь долг. */
export const totalDebt = (state: GameState): number => state.loans.items.reduce((s, l) => s + l.principal, 0);

/** Сколько ещё можно занять в банке. */
export const bankRoom = (bank: Bank, state: GameState): number => Math.max(0, bankLimit(bank, state) - owedTo(state, bank.id));

/** Дней просрочки (0 — кредит в срок). */
export const overdueDays = (state: GameState, loan: Loan): number => Math.max(0, gameDay(state) - loan.dueDay);

/** Ставка за день с учётом просрочки. */
export function dailyRate(state: GameState, loan: Loan): number {
  const bank = bankById.get(loan.bankId);
  if (!bank) return 0;
  return bank.interestPerDay * (overdueDays(state, loan) > 0 ? balance.loans.overdueMultiplier : 1);
}

/** Аккредитация приостановлена: кредит просрочен дольше льготных дней — торговать на аукционе нельзя. */
export const accreditationSuspended = (state: GameState): boolean =>
  state.loans.items.some((l) => overdueDays(state, l) > balance.loans.graceDays);

export const availableBanks = (): readonly Bank[] => banks;
