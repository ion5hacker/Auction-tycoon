import { periodSummary } from '../ledger';
import { interestPerDay } from './upkeep';
import { currentOffice } from '../office/info';
import { payrollPerDay } from '../staff/effects';
import type { DaySummary } from '../sales/types';
import type { GameState } from '../state';
import { gameDay } from '../day';

/** Дней в отчётном периоде. */
export const REPORT_DAYS = 7;

/** Отчёт за последние 7 игровых дней, включая сегодняшний. */
export function weekReport(state: GameState): DaySummary {
  const today = gameDay(state);
  return periodSummary(state.ledger, today - REPORT_DAYS + 1, today);
}

export interface Forecast {
  salaries: number;
  rent: number;
  interest: number;
  total: number;
  /** Хватает ли денег на завтрашние обязательства. */
  covered: boolean;
  /** Сколько не хватает (0, если хватает). */
  shortfall: number;
}

/**
 * Что спишется в начале следующего игрового дня: зарплаты, аренда, проценты. Это предупреждение игроку:
 * не хватило на зарплату — сотрудник уходит, на аренду — офис понижается, на проценты — они капитализируются.
 */
export function forecast(state: GameState): Forecast {
  const salaries = payrollPerDay(state);
  const rent = currentOffice(state).rentPerDay;
  const interest = interestPerDay(state);
  const total = salaries + rent + interest;
  return { salaries, rent, interest, total, covered: state.money >= total, shortfall: Math.max(0, total - state.money) };
}
