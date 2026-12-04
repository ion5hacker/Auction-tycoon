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
  /** Наличные + стоимость машин, которые ещё не проданы, и машин коллекции (по цене покупки). */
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
  /** Соперники к концу: увели у бота, уступили боту, выиграли всего (с покупками вне торгов бота). */
  rivals: { taken: number; beaten: number; wins: number };
  /** Ремонтов, замеченных на конец игрового дня (короткий ремонт внутри дня не виден — оценка снизу), машин в коллекции. */
  repairs: number;
  collection: number;
  /** День банкротства (игра замерла) или null. */
  bankruptDay: number | null;
  /** Сколько заплачено за хранение за всю игру, иены (по записям книги учёта). */
  storagePaid: number;
  /** Сколько контейнеров открыто за игру. */
  containers: number;
  /** Крупные контракты: выполнено, сорвано (по исчезновению принятого контракта и росту репутации), репутация в конце. */
  contracts: { done: number; failed: number; reputation: number };
}

/** Бот играет `days` игровых дней от стартовых денег. Детерминирован по (seed, strategy). */
export function runSim<S extends Strategy = Strategy>(seed: string, days: number, strategy: S = DEFAULT_STRATEGY as S, play: PlayDay<S> = playDay as PlayDay<S>, start: Partial<GameState> = {}): SimResult {
  let s: GameState = { ...createInitialState(seed, 0), ...start };
  const start0 = s;
  let repairs = 0;
  let storagePaid = 0;
  const seen = new WeakSet<object>(); // книга учёта чистится от старых записей — считаем каждую запись один раз
  const rows: DayRow[] = [];
  const contracts = { done: 0, failed: 0 };
  for (let day = 0; day < days; day++) {
    const before = s.garage.filter((c) => c.repair).map((c) => c.id);
    const active = s.contracts.list.filter((c) => c.accepted).map((c) => c.id);
    const rep = s.reputation;
    s = play(s, day, strategy);
    const ended = active.filter((id) => !s.contracts.list.some((c) => c.id === id)).length;
    if (ended > 0) (s.reputation > rep ? (contracts.done += ended) : (contracts.failed += ended));
    repairs += s.garage.filter((c) => c.repair && !before.includes(c.id)).length;
    for (const e of s.ledger) {
      if (seen.has(e)) continue;
      seen.add(e);
      if (e.kind === 'storage') storagePaid -= e.amount;
    }
    const stock = s.garage.reduce((sum, c) => sum + c.cost + (c.shipment?.fee ?? 0), 0) + s.purchases.reduce((sum, p) => sum + p.cost, 0) + s.collection.cars.reduce((sum, c) => sum + c.cost, 0);
    rows.push({ day: day + 1, money: s.money, netWorth: s.money + stock, deals: s.sales.stats.deals, profit: s.sales.stats.profit, level: s.level, rank: s.rank, debt: totalDebt(s), countries: countries.filter((c) => meetsRequires(s, c.requires)).length, assets: s.warehouses.owned.length + s.fleet.owned.length + s.branches.owned.length });
  }
  const journal = s.sales.journal;
  return {
    rows,
    deals: s.sales.stats.deals,
    profit: s.sales.stats.profit,
    owned: [...s.warehouses.owned, ...s.fleet.owned, ...s.branches.owned],
    rivals: Object.values(s.rivals.stats).reduce((a, r) => ({ taken: a.taken + r.taken, beaten: a.beaten + r.beaten, wins: a.wins + r.wins }), { taken: 0, beaten: 0, wins: 0 }),
    repairs,
    bankruptDay: s.bankruptcy ? s.bankruptcy.day + 1 : null,
    collection: s.collection.cars.length,
    storagePaid,
    containers: s.containers.nextId - start0.containers.nextId,
    contracts: { ...contracts, reputation: s.reputation },
    lossShare: journal.length ? journal.filter((d) => d.profit < 0).length / journal.length : 0,
  };
}
