import { balance, bankById } from '../../data';
import type { GameEvent } from '../events';
import { book } from '../ledger';
import { bankRoom, dailyRate, insolvent, totalDebt } from '../loans/info';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';
import { dayStartMs, gameDay } from '../day';

export type LoanAction =
  | { type: 'loan.take'; bankId: string; amount: number }
  | { type: 'loan.repay'; loanId: string; amount: number }
  | { type: 'loan.tick' };

const step = balance.loans.step;

export type TakeBlock = 'unknown' | 'locked' | 'step' | 'limit';
export type RepayBlock = 'unknown' | 'amount' | 'funds';

/** Почему кредит нельзя взять (null — можно). Для UI и системы. */
export function takeBlock(state: GameState, bankId: string, amount: number): TakeBlock | null {
  const bank = bankById.get(bankId);
  if (!bank) return 'unknown';
  if (!meetsRequires(state, bank.requires)) return 'locked';
  if (!Number.isInteger(amount) || amount <= 0 || amount % step !== 0) return 'step';
  if (amount > bankRoom(bank, state)) return 'limit';
  return null;
}

/** Почему погашение невозможно. Сумма: от 1 ¥ до всего долга по кредиту; шаг — только для частичного погашения. */
export function repayBlock(state: GameState, loanId: string, amount: number): RepayBlock | null {
  const loan = state.loans.items.find((l) => l.id === loanId);
  if (!loan) return 'unknown';
  if (!Number.isInteger(amount) || amount <= 0 || amount > loan.principal) return 'amount';
  if (amount < loan.principal && amount % step !== 0) return 'amount';
  if (amount > state.money) return 'funds';
  return null;
}

/**
 * Кредиты. Проценты списываются в начале каждого игрового дня (офлайн-дни догоняются); не хватило денег —
 * проценты прибавляются к долгу. После срока ставка растёт, а через `graceDays` приостанавливается
 * аккредитация (см. `accreditationSuspended`: на аукцион нельзя, пока долг не погашен).
 */
export const loansSystem: System<LoanAction> = (state, action) => {
  const now = state.clock.gameMs;
  switch (action?.type) {
    case 'loan.take': {
      if (takeBlock(state, action.bankId, action.amount)) return noop(state);
      const bank = bankById.get(action.bankId)!;
      const id = `loan-${state.loans.taken + 1}`;
      const today = gameDay(state);
      const loans = {
        items: [...state.loans.items, { id, bankId: bank.id, principal: action.amount, takenAtMs: now, dueDay: today + bank.termDays }],
        taken: state.loans.taken + 1,
        paidThroughDay: Math.max(state.loans.paidThroughDay, today),
      };
      const s = book({ ...state, loans }, 'loan', action.amount, id);
      return { state: s, events: [{ type: 'money.changed', delta: action.amount }, { type: 'loan.taken', loanId: id, amount: action.amount }] };
    }
    case 'loan.repay': {
      if (repayBlock(state, action.loanId, action.amount)) return noop(state);
      const loan = state.loans.items.find((l) => l.id === action.loanId)!;
      const closed = action.amount === loan.principal;
      const items = closed
        ? state.loans.items.filter((l) => l.id !== loan.id)
        : state.loans.items.map((l) => (l.id === loan.id ? { ...l, principal: l.principal - action.amount } : l));
      const s = book({ ...state, loans: { ...state.loans, items } }, 'loan', -action.amount, loan.id);
      return { state: s, events: [{ type: 'money.changed', delta: -action.amount }, { type: 'loan.repaid', loanId: loan.id, amount: action.amount, closed }] };
    }
    case 'loan.tick': {
      const today = gameDay(state);
      if (state.loans.items.length === 0 || (today <= state.loans.paidThroughDay && (state.bankruptcy || !insolvent(state)))) return noop(state);
      let s = state;
      const events: GameEvent[] = [];
      for (let day = state.loans.paidThroughDay + 1; day <= today; day++) {
        const dayStart = dayStartMs(day);
        // На момент `day` просрочка считается по этому дню, а не по «сейчас»: офлайн-догон честный.
        const at = { ...s, clock: { ...s.clock, gameMs: dayStart } };
        for (const loan of s.loans.items.filter((l) => l.takenAtMs < dayStart)) {
          const interest = Math.max(1, Math.round(loan.principal * dailyRate(at, loan)));
          if (s.money >= interest) {
            s = book(s, 'interest', -interest, loan.id, dayStart);
            events.push({ type: 'money.changed', delta: -interest });
          } else {
            s = { ...s, loans: { ...s.loans, items: s.loans.items.map((l) => (l.id === loan.id ? { ...l, principal: l.principal + interest } : l)) } };
            events.push({ type: 'loan.capitalized', loanId: loan.id, amount: interest });
          }
        }
      }
      s = { ...s, loans: { ...s.loans, paidThroughDay: today } };
      // Банкротство: просрочка и долг больше имущества — выхода нет, игра замирает (экран банкротства, новая игра).
      if (!s.bankruptcy && insolvent(s)) {
        const debt = totalDebt(s);
        s = { ...s, bankruptcy: { day: today, debt } };
        events.push({ type: 'company.bankrupt', day: today, debt });
      }
      return { state: s, events };
    }
  }
  return noop(state);
};
