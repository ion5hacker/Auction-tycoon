import { balance } from '../data';
import type { GameState } from './state';
import type { DaySummary, LedgerEntry } from './sales/types';
import { dayOf } from './clock';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;

/** Добавляет запись в книгу учёта и убирает записи старше `ledgerKeepDays`. Не система, а утилита. */
export function addLedger(state: GameState, entry: LedgerEntry): GameState {
  const oldest = dayOf(state.clock.gameMs, dayMs()) - balance.sales.ledgerKeepDays;
  const ledger = [...state.ledger, entry].filter((e) => dayOf(e.atMs, dayMs()) >= oldest);
  return { ...state, ledger };
}

const empty = (day: number): DaySummary => ({ day, purchases: 0, freight: 0, salaries: 0, office: 0, interest: 0, loans: 0, revenue: 0, net: 0 });

function add(s: DaySummary, e: LedgerEntry): void {
  switch (e.kind) {
    case 'purchase': s.purchases += -e.amount; break;
    case 'freight': s.freight += -e.amount; break;
    case 'salary': s.salaries += -e.amount; break;
    case 'office': s.office += -e.amount; break;
    case 'interest': s.interest += -e.amount; break;
    case 'sale': s.revenue += e.amount; break;
    case 'loan': s.loans += e.amount; return; // долг не доход и не расход: в «итого» не входит
  }
  s.net += e.amount;
}

/** Сводка игрового дня: расходы по видам, выручка, итог. */
export function daySummary(ledger: readonly LedgerEntry[], day: number): DaySummary {
  const s = empty(day);
  for (const e of ledger) if (dayOf(e.atMs, dayMs()) === day) add(s, e);
  return s;
}

/** Сводка за дни `fromDay..toDay` включительно (отчёт за неделю). В поле `day` — последний день периода. */
export function periodSummary(ledger: readonly LedgerEntry[], fromDay: number, toDay: number): DaySummary {
  const s = empty(toDay);
  for (const e of ledger) {
    const d = dayOf(e.atMs, dayMs());
    if (d >= fromDay && d <= toDay) add(s, e);
  }
  return s;
}
