import { balance, warehouseById } from '../../data';
import { dayOf } from '../clock';
import type { GameEvent } from '../events';
import { addLedger } from '../ledger';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type WarehouseAction = { type: 'warehouse.buy'; warehouseId: string } | { type: 'warehouse.sell'; warehouseId: string } | { type: 'warehouse.tick' };

export type WarehouseBlock = 'unknown' | 'owned' | 'locked' | 'funds';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
// В книге учёта склады идут вместе с офисными расходами и залами (отдельной статьи пока нет).
const charge = (s: GameState, amount: number, atMs: number, ref: string): GameState => addLedger({ ...s, money: s.money - amount }, { atMs, kind: 'office', amount: -amount, carId: ref });

export function buyBlock(state: GameState, id: string): WarehouseBlock | null {
  const w = warehouseById.get(id);
  if (!w) return 'unknown';
  if (state.warehouses.owned.includes(id)) return 'owned';
  if (!meetsRequires(state, w.requires)) return 'locked';
  if (state.money < w.buyCost) return 'funds';
  return null;
}

/**
 * Свои склады в портах: покупка за разовую цену, аренда каждый игровой день (в том числе за офлайн-дни),
 * продажа возвращает долю цены. Не хватило денег на аренду — склад закрывается. Скидки в порту — через core/effects.ts.
 */
export const warehousesSystem: System<WarehouseAction> = (state, action) => {
  const now = state.clock.gameMs;
  switch (action?.type) {
    case 'warehouse.buy': {
      if (buyBlock(state, action.warehouseId)) return noop(state);
      const w = warehouseById.get(action.warehouseId)!;
      const first = state.warehouses.owned.length === 0;
      const paidThroughDay = first ? dayOf(now, dayMs()) : state.warehouses.paidThroughDay; // первая покупка: аренда с завтрашнего дня
      const s = charge({ ...state, warehouses: { owned: [...state.warehouses.owned, w.id], paidThroughDay } }, w.buyCost, now, w.id);
      return { state: s, events: [{ type: 'money.changed', delta: -w.buyCost }, { type: 'warehouse.bought', warehouseId: w.id }] };
    }
    case 'warehouse.sell': {
      const w = warehouseById.get(action.warehouseId);
      if (!w || !state.warehouses.owned.includes(w.id)) return noop(state);
      const refund = Math.round(w.buyCost * balance.office.refundShare);
      const s = charge({ ...state, warehouses: { ...state.warehouses, owned: state.warehouses.owned.filter((x) => x !== w.id) } }, -refund, now, w.id);
      return { state: s, events: [{ type: 'money.changed', delta: refund }, { type: 'warehouse.closed', warehouseId: w.id, reason: 'sold' }] };
    }
    case 'warehouse.tick': {
      if (state.warehouses.owned.length === 0) return noop(state);
      const today = dayOf(now, dayMs());
      if (today <= state.warehouses.paidThroughDay) return noop(state);
      let s = state;
      const events: GameEvent[] = [];
      for (let day = state.warehouses.paidThroughDay + 1; day <= today; day++) {
        for (const id of [...s.warehouses.owned]) {
          const w = warehouseById.get(id);
          if (!w || w.rentPerDay === 0) continue;
          if (s.money >= w.rentPerDay) {
            s = charge(s, w.rentPerDay, day * dayMs(), w.id);
            events.push({ type: 'money.changed', delta: -w.rentPerDay });
          } else {
            s = { ...s, warehouses: { ...s.warehouses, owned: s.warehouses.owned.filter((x) => x !== id) } };
            events.push({ type: 'warehouse.closed', warehouseId: id, reason: 'unpaid' });
          }
        }
      }
      return { state: { ...s, warehouses: { ...s.warehouses, paidThroughDay: today } }, events };
    }
  }
  return noop(state);
};
