import { balance } from '../../data';
import { trustAfterPenalty, trustOf } from '../dealers/trust';
import { anyoneOrders, newOrders } from '../orders/generate';
import { book } from '../ledger';
import { advanceShare, isWrongCar, matchesOrder, orderPayout } from '../orders/match';
import { closeDeal } from '../sales/deal';
import type { GameState } from '../state';
import type { Order } from '../sales/types';
import { noop, type System, type SystemResult } from './types';
import { gameDay } from '../day';

export type OrderAction =
  | { type: 'order.fulfill'; orderId: string; carId: string }
  | { type: 'order.accept'; orderId: string }
  | { type: 'order.tick' }
  /** Офлайн-догон: дни до `throughDay` включительно заказов не дают (игрок их не видел — просрочка стоила бы доверия). */
  | { type: 'order.skip'; throughDay: number };

const cfg = () => balance.orders;

const penalize = (s: GameState, dealerId: string, loss: number): GameState => ({ ...s, trust: { ...s.trust, [dealerId]: trustAfterPenalty(trustOf(s, dealerId), loss) } });
/** Провал принятого заказа: штраф доверием, аванс возвращается дилеру (деньги и запись в книге учёта). */
function fail(state: GameState, o: Order, loss: number, reason: 'expired' | 'wrong'): SystemResult {
  let s = penalize(withoutOrder(state, o.id), o.dealerId, loss);
  const events: SystemResult['events'] = [{ type: 'order.failed', orderId: o.id, reason }];
  if (o.advance > 0) {
    s = book(s, 'sale', -o.advance, o.id);
    events.push({ type: 'money.changed', delta: -o.advance });
  }
  return { state: s, events };
}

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
        return fail(state, o, cfg().trustLossWrong, 'wrong');
      }
      if (!o.accepted) return noop(state);
      const payout = orderPayout(car, o);
      const r = closeDeal(withoutOrder(state, o.id), car.id, o.dealerId, 'JPY', payout, o.advance);
      const bonus = { ...r.state, trust: { ...r.state.trust, [o.dealerId]: Math.min(balance.trust.max, trustOf(r.state, o.dealerId) + cfg().trustGain) } };
      return { state: bonus, events: [...r.events, { type: 'order.done', orderId: o.id, carId: car.id, price: payout }] };
    }

    case 'order.accept': {
      const o = state.orders.open.find((x) => x.id === action.orderId);
      if (!o || o.accepted || state.clock.gameMs >= o.buyByMs) return noop(state);
      // Аванс: чем выше доверие, тем большую долю будущей выплаты дилер переводит вперёд (оценка по бюджету).
      const advance = Math.round(o.budget * (1 + o.commission) * advanceShare(trustOf(state, o.dealerId)));
      const open = state.orders.open.map((x) => (x.id === o.id ? { ...x, accepted: true, advance } : x));
      const next = book({ ...state, orders: { ...state.orders, open } }, 'sale', advance, o.id);
      return { state: next, events: advance === 0 ? [] : [{ type: 'money.changed', delta: advance }] };
    }

    case 'order.skip':
      return action.throughDay > state.orders.generatedThroughDay ? { state: { ...state, orders: { ...state.orders, generatedThroughDay: action.throughDay } }, events: [] } : noop(state);

    case 'order.tick': {
      const now = state.clock.gameMs;
      let s = state;
      const events: SystemResult['events'] = [];
      for (const o of state.orders.open) {
        if (!o.accepted && now >= o.buyByMs) s = withoutOrder(s, o.id); // не принят вовремя: просто исчез, без штрафа
        else if (now >= o.deadlineMs) {
          const r = fail(s, o, cfg().trustLossExpired, 'expired');
          s = r.state;
          events.push(...r.events);
        }
      }
      const day = gameDay(s);
      if (day > s.orders.generatedThroughDay && anyoneOrders(s)) {
        const made = newOrders(s, day);
        s = { ...s, orders: { open: [...s.orders.open, ...made], nextId: s.orders.nextId + made.length, generatedThroughDay: day } };
      }
      return s === state ? noop(state) : { state: s, events };
    }
  }
  return noop(state);
};
