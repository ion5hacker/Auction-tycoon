import type { CrewWork } from '../../schemas/staff';
import type { GameEvent } from '../events';
import type { GameState } from '../state';

/** Что случилось, пока игрока не было, и что ждёт его решения. Не часть сейва: живёт до закрытия окна. */
export interface OfflineReport {
  /** Сколько игрового времени прошло, мс (с учётом лимита офлайн-прогресса). */
  awayMs: number;
  /** Прогресс обрезан лимитом `maxOfflineHours`. */
  capped: boolean;
  moneyDelta: number;
  lotsWon: number;
  carsSold: number;
  salesProfit: number;
  shipsArrived: number;
  shipsDamaged: number;
  ordersDone: number;
  ordersFailed: number;
  questsDone: number;
  /** Id мировых событий, начавшихся за время отсутствия. */
  worldEvents: string[];
  rankUp: number | null;
  levelUp: number | null;
  staffLeft: number;
  biddersDropped: number;
  /** Что штат сделал сам, по видам дел (события `crew.done`). */
  crew: Record<CrewWork, number>;
  /** Что ждёт игрока сейчас. */
  waiting: { arrived: number; unpaid: number; orders: number };
}

/** Сводка по событиям, пока шёл догон времени: `before` — состояние до, `after` — после. Чистая функция. */
export function buildReport(before: GameState, after: GameState, events: readonly GameEvent[], awayMs: number, capped: boolean): OfflineReport {
  const count = (type: GameEvent['type']) => events.filter((e) => e.type === type).length;
  const sold = events.filter((e): e is Extract<GameEvent, { type: 'car.sold' }> => e.type === 'car.sold');
  const lastOf = <T extends GameEvent['type']>(type: T) => events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type).at(-1);
  return {
    awayMs,
    capped,
    moneyDelta: after.money - before.money,
    lotsWon: count('lot.won'),
    carsSold: sold.length,
    salesProfit: sold.reduce((sum, e) => sum + e.profit, 0),
    shipsArrived: count('ship.arrived'),
    shipsDamaged: count('ship.damaged'),
    ordersDone: count('order.done'),
    ordersFailed: count('order.failed'),
    questsDone: count('quest.done'),
    worldEvents: events.flatMap((e) => (e.type === 'world.started' ? [e.eventId] : [])),
    rankUp: lastOf('rank.up')?.rank ?? null,
    levelUp: lastOf('level.up')?.level ?? null,
    staffLeft: count('staff.left'),
    biddersDropped: count('bidder.dropped'),
    crew: events.reduce((acc, e) => (e.type === 'crew.done' ? { ...acc, [e.work]: acc[e.work] + 1 } : acc), { order: 0, pay: 0, ship: 0, sell: 0, repay: 0 } as Record<CrewWork, number>),
    waiting: {
      arrived: after.garage.filter((c) => c.status === 'arrived').length,
      unpaid: after.purchases.length,
      orders: after.orders.open.length,
    },
  };
}
