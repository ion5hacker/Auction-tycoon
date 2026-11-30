import { createInitialState } from '../core/state';
import { DEFAULT_STRATEGY, playDay, type Strategy } from './bot';

export interface DayRow {
  day: number;
  /** Наличные на конец дня. */
  money: number;
  /** Наличные + стоимость машин, которые ещё не проданы (по цене покупки). */
  netWorth: number;
  deals: number;
  profit: number;
  /** Уровень игрока (опыт за лоты и продажи). */
  level: number;
  rank: number;
}

export interface SimResult {
  rows: DayRow[];
  deals: number;
  profit: number;
  /** Доля убыточных сделок среди всех. */
  lossShare: number;
}

/** Бот играет `days` игровых дней от стартовых денег. Детерминирован по (seed, strategy). */
export function runSim(seed: string, days: number, strategy: Strategy = DEFAULT_STRATEGY): SimResult {
  let s = createInitialState(seed, 0);
  const rows: DayRow[] = [];
  for (let day = 0; day < days; day++) {
    s = playDay(s, day, strategy);
    const stock = s.garage.reduce((sum, c) => sum + c.cost + (c.shipment?.fee ?? 0), 0) + s.purchases.reduce((sum, p) => sum + p.cost, 0);
    rows.push({ day: day + 1, money: s.money, netWorth: s.money + stock, deals: s.sales.stats.deals, profit: s.sales.stats.profit, level: s.level, rank: s.rank });
  }
  const journal = s.sales.journal;
  return {
    rows,
    deals: s.sales.stats.deals,
    profit: s.sales.stats.profit,
    lossShare: journal.length ? journal.filter((d) => d.profit < 0).length / journal.length : 0,
  };
}
