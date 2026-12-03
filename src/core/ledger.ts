import { balance } from '../data';
import type { GameState } from './state';
import type { DaySummary, LedgerEntry } from './sales/types';
import { dayAt, gameDay } from './day';

/** Добавляет запись в книгу учёта и убирает записи старше `ledgerKeepDays`. Не система, а утилита. */
function addLedger(state: GameState, entry: LedgerEntry): GameState {
  const oldest = gameDay(state) - balance.sales.ledgerKeepDays;
  const ledger = [...state.ledger, entry].filter((e) => dayAt(e.atMs) >= oldest);
  return { ...state, ledger };
}

/**
 * Деньги игрока меняются на `delta` (расход — со знаком минус), и это попадает в книгу учёта статьёй `kind`.
 * `ref` — к чему относится запись (машина, сотрудник, кредит…), `atMs` — когда (по умолчанию «сейчас»). Ноль — без изменений.
 */
export function book(state: GameState, kind: LedgerEntry['kind'], delta: number, ref: string, atMs: number = state.clock.gameMs): GameState {
  if (delta === 0) return state;
  return addLedger({ ...state, money: state.money + delta }, { atMs, kind, amount: delta, carId: ref });
}

const empty = (day: number): DaySummary => ({ day, purchases: 0, freight: 0, salaries: 0, office: 0, interest: 0, storage: 0, loans: 0, revenue: 0, net: 0 });

function add(s: DaySummary, e: LedgerEntry): void {
  switch (e.kind) {
    case 'purchase': s.purchases += -e.amount; break;
    case 'freight': s.freight += -e.amount; break;
    case 'salary': s.salaries += -e.amount; break;
    case 'office': s.office += -e.amount; break;
    case 'interest': s.interest += -e.amount; break;
    case 'storage': s.storage += -e.amount; break;
    case 'sale': s.revenue += e.amount; break;
    case 'loan': s.loans += e.amount; return; // долг не доход и не расход: в «итого» не входит
  }
  s.net += e.amount;
}

/** Сводка игрового дня: расходы по видам, выручка, итог. */
export function daySummary(ledger: readonly LedgerEntry[], day: number): DaySummary {
  const s = empty(day);
  for (const e of ledger) if (dayAt(e.atMs) === day) add(s, e);
  return s;
}

/** Сводка за дни `fromDay..toDay` включительно (отчёт за неделю). В поле `day` — последний день периода. */
export function periodSummary(ledger: readonly LedgerEntry[], fromDay: number, toDay: number): DaySummary {
  const s = empty(toDay);
  for (const e of ledger) {
    const d = dayAt(e.atMs);
    if (d >= fromDay && d <= toDay) add(s, e);
  }
  return s;
}
