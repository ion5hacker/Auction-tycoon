import { balance } from '../../data';
import { trustAfterPenalty, trustOf } from '../dealers/trust';
import { anyoneOrders, newOrders, today } from '../orders/generate';
import { isWrongCar, matchesOrder, orderPayout } from '../orders/match';
import { closeDeal } from '../sales/deal';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type OrderAction = { type: 'order.fulfill'; orderId: string; carId: string } | { type: 'order.tick' };

const cfg = () => balance.orders;

const penalize = (s: GameState, dealerId: string, loss: number): GameState => ({ ...s, trust: { ...s.trust, [dealerId]: trustAfterPenalty(trustOf(s, dealerId), loss) } });
const withoutOrder = (s: GameState, id: string): GameState => ({ ...s, orders: { ...s.orders, open: s.orders.open.filter((o) => o.id !== id) } });

/**
 * Заказы дилеров по описанию: «класс, оценка от N, фиксированная цена, до срока».
 * Выполнение — вместо торга: цена известна, поэтому доверие растёт сильнее. Просрочка и «привёз не то» его снижают.
 */
export const ordersSystem: System<OrderAction> = (state, action) => {
  switch (action?.type) {
    case 'order.fulfill': {
      const o = state.orders.open.find((x) => x.id === action.orderId);
      const car = state.garage.find((c) => c.id === action.carId);
      if (!o || !car || state.clock.gameMs >= o.deadlineMs || !matchesOrder(car, o) || state.sales.offers[car.id]) return noop(state);
      if (isWrongCar(car, o)) {
        // Дилер осмотрел машину: оценка в листе завышена. Заказ потерян, машина остаётся у игрока.
        const s = penalize(withoutOrder(state, o.id), o.dealerId, cfg().trustLossWrong);
        return { state: s, events: [{ type: 'order.failed', orderId: o.id, reason: 'wrong' }] };
      }
      const payout = orderPayout(car, o);
      const r = closeDeal(withoutOrder(state, o.id), car.id, o.dealerId, 'JPY', payout);
      const bonus = { ...r.state, trust: { ...r.state.trust, [o.dealerId]: Math.min(balance.trust.max, trustOf(r.state, o.dealerId) + cfg().trustGain) } };
      return { state: bonus, events: [...r.events, { type: 'order.done', orderId: o.id, carId: car.id, price: payout }] };
    }

    case 'order.tick': {
      const now = state.clock.gameMs;
      let s = state;
      const events: SystemResult['events'] = [];
      for (const o of state.orders.open.filter((x) => now >= x.deadlineMs)) {
        s = penalize(withoutOrder(s, o.id), o.dealerId, cfg().trustLossExpired);
        events.push({ type: 'order.failed', orderId: o.id, reason: 'expired' });
      }
      const day = today(s);
      if (day > s.orders.generatedThroughDay && anyoneOrders(s)) {
        const made = newOrders(s, day);
        s = { ...s, orders: { open: [...s.orders.open, ...made], nextId: s.orders.nextId + made.length, generatedThroughDay: day } };
      }
      return s === state ? noop(state) : { state: s, events };
    }
  }
  return noop(state);
};
