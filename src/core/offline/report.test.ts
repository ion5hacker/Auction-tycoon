import { describe, it, expect } from 'vitest';
import type { GameEvent } from '../events';
import { createInitialState } from '../state';
import { buildReport } from './report';

const s0 = createInitialState('rep', 0);
const ev = (...e: GameEvent[]) => e;

describe('сводка «пока тебя не было»', () => {
  it('считает события и деньги; ранг и уровень — последние', () => {
    const after = { ...s0, money: s0.money + 700_000 };
    const r = buildReport(s0, after, ev(
      { type: 'lot.won', lotId: 'a', modelId: 'm', price: 1 }, { type: 'lot.won', lotId: 'b', modelId: 'm', price: 1 },
      { type: 'car.sold', carId: 'c', dealerId: 'dealer_vadim', price: 9, profit: 400_000 }, { type: 'car.sold', carId: 'd', dealerId: 'dealer_vadim', price: 9, profit: -50_000 },
      { type: 'ship.arrived', shipId: 'c' }, { type: 'ship.damaged', shipId: 'c', damage: 0.1 },
      { type: 'order.done', orderId: 'o', carId: 'c', price: 1 }, { type: 'order.failed', orderId: 'p', reason: 'expired' },
      { type: 'quest.done', questId: 'q', money: 1, xp: 1 }, { type: 'world.started', eventId: 'storm' },
      { type: 'rank.up', rank: 2 }, { type: 'rank.up', rank: 3 }, { type: 'level.up', level: 2 }, { type: 'level.up', level: 3 },
      { type: 'staff.left', employeeId: 'e', reason: 'unpaid' }, { type: 'bidder.dropped', lotId: 'x', reason: 'day_over', day: 0 },
    ), 3_600_000, false);
    expect(r).toMatchObject({
      awayMs: 3_600_000, capped: false, moneyDelta: 700_000, lotsWon: 2, carsSold: 2, salesProfit: 350_000,
      shipsArrived: 1, shipsDamaged: 1, ordersDone: 1, ordersFailed: 1, questsDone: 1, worldEvents: ['storm'],
      rankUp: 3, levelUp: 3, staffLeft: 1, biddersDropped: 1,
    });
  });
  it('тихое отсутствие: нули и null; ожидающие дела берутся из итогового состояния', () => {
    const after = {
      ...s0,
      garage: [{ status: 'arrived' }, { status: 'shipping' }] as never,
      purchases: [{}] as never,
      orders: { ...s0.orders, open: [{}, {}] as never },
    };
    const r = buildReport(s0, after, [], 600_000, true);
    expect(r).toMatchObject({ moneyDelta: 0, lotsWon: 0, rankUp: null, levelUp: null, capped: true, waiting: { arrived: 1, unpaid: 1, orders: 2 } });
  });
});
