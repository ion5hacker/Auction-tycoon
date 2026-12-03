import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../core/state';
import { newOrders } from '../core/orders/generate';
import { dayStartMs } from '../core/day';
import { balance } from '../data';
import { playSmartDay, SMART_STRATEGY } from '../sim/smart';
import { exportSave, importSave, parseSave } from './codec';

/** Сейв, записанный из этого состояния, загрузится обратно тем же состоянием (схема его не отвергнет и не обрежет). */
function roundTrips(s: GameState, label: string): void {
  const json = JSON.parse(JSON.stringify(s)) as GameState;
  let back: GameState;
  try {
    back = parseSave(json);
  } catch (err) {
    throw new Error(`${label}: ${(err as Error).message.slice(0, 1500)}`);
  }
  expect(back, label).toEqual(json);
}

describe('сейв живой игры загружается обратно', () => {
  it('открытый заказ по номеру лота (цены нет — только бюджет и комиссия)', () => {
    const day = 7; // понедельник: залы работают
    let found: GameState | undefined;
    for (let i = 0; i < 80 && !found; i++) {
      const base = createInitialState(`lot-order-${i}`, 0);
      const s: GameState = { ...base, rank: balance.orders.lot.requires.rank ?? 4, trust: { dealer_vadim: 60 }, clock: { ...base.clock, gameMs: dayStartMs(day) } };
      const lot = newOrders(s, day).find((o) => o.kind === 'lot');
      if (lot) found = { ...s, orders: { ...s.orders, open: [lot], nextId: 2 } };
    }
    expect(found).toBeDefined();
    roundTrips(found!, 'lot order');
    expect(importSave(exportSave(found!))).toEqual(found);
  });

  it('умный бот 45 дней: каждый вечер сейв проходит схему без потерь', () => {
    let s = createInitialState('c', 0);
    for (let d = 0; d < 45; d++) {
      s = playSmartDay(s, d, SMART_STRATEGY);
      roundTrips(s, `day ${d}`);
    }
  }, 60_000);
});
