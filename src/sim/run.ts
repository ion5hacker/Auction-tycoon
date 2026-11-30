import { createInitialState } from '../core/state';
import { DEFAULT_STRATEGY, playDay, type Strategy } from './bot';
import { countries } from '../data';
import { meetsRequires } from '../core/requires';
import { totalDebt } from '../core/loans/info';
import type { GameState } from '../core/state';

/** Один игровой день игрока-бота. */
export type PlayDay<S extends Strategy = Strategy> = (s: GameState, day: number, st: S) => GameState;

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
  /** Долг по кредитам и число открытых стран. */
  debt: number;
  countries: number;
  /** Склады + суда + филиалы в собственности. */
  assets: number;
}

export interface SimResult {
  rows: DayRow[];
  deals: number;
  profit: number;
  /** Доля убыточных сделок среди всех. */
  lossShare: number;
  /** Что куплено к концу: склады, суда, филиалы. */
  owned: string[];
}

/** Бот играет `days` игровых дней от стартовых денег. Детерминирован по (seed, strategy). */
export function runSim<S extends Strategy = Strategy>(seed: string, days: number, strategy: S = DEFAULT_STRATEGY as S, play: PlayDay<S> = playDay as PlayDay<S>): SimResult {
  let s = createInitialState(seed, 0);
  const rows: DayRow[] = [];
  for (let day = 0; day < days; day++) {
    s = play(s, day, strategy);
    const stock = s.garage.reduce((sum, c) => sum + c.cost + (c.shipment?.fee ?? 0), 0) + s.purchases.reduce((sum, p) => sum + p.cost, 0);
    rows.push({ day: day + 1, money: s.money, netWorth: s.money + stock, deals: s.sales.stats.deals, profit: s.sales.stats.profit, level: s.level, rank: s.rank, debt: totalDebt(s), countries: countries.filter((c) => meetsRequires(s, c.requires)).length, assets: s.warehouses.owned.length + s.fleet.owned.length + s.branches.owned.length });
  }
  const journal = s.sales.journal;
  return {
    rows,
    deals: s.sales.stats.deals,
    profit: s.sales.stats.profit,
    owned: [...s.warehouses.owned, ...s.fleet.owned, ...s.branches.owned],
    lossShare: journal.length ? journal.filter((d) => d.profit < 0).length / journal.length : 0,
  };
}
