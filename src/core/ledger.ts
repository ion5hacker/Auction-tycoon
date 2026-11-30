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

/** Сводка игрового дня: что потрачено на покупки и фрахт, что выручено. */
export function daySummary(ledger: readonly LedgerEntry[], day: number): DaySummary {
  const s: DaySummary = { day, purchases: 0, freight: 0, salaries: 0, office: 0, revenue: 0, net: 0 };
  for (const e of ledger) {
    if (dayOf(e.atMs, dayMs()) !== day) continue;
    if (e.kind === 'purchase') s.purchases += -e.amount;
    else if (e.kind === 'freight') s.freight += -e.amount;
    else if (e.kind === 'salary') s.salaries += -e.amount;
    else if (e.kind === 'office') s.office += -e.amount;
    else s.revenue += e.amount;
    s.net += e.amount;
  }
  return s;
}
