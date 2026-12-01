import { warehouseById } from '../../data';
import { buyOwned, payUpkeep, sellOwned } from '../owned';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type WarehouseAction = { type: 'warehouse.buy'; warehouseId: string } | { type: 'warehouse.sell'; warehouseId: string } | { type: 'warehouse.tick' };

export type WarehouseBlock = 'unknown' | 'owned' | 'locked' | 'funds';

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
  switch (action?.type) {
    case 'warehouse.buy': {
      if (buyBlock(state, action.warehouseId)) return noop(state);
      const w = warehouseById.get(action.warehouseId)!;
      return { state: buyOwned(state, 'warehouses', w.id, w.buyCost), events: [{ type: 'money.changed', delta: -w.buyCost }, { type: 'warehouse.bought', warehouseId: w.id }] };
    }
    case 'warehouse.sell': {
      const w = warehouseById.get(action.warehouseId);
      if (!w || !state.warehouses.owned.includes(w.id)) return noop(state);
      const sold = sellOwned(state, 'warehouses', w.id, w.buyCost);
      return { state: sold.state, events: [{ type: 'money.changed', delta: sold.refund }, { type: 'warehouse.closed', warehouseId: w.id, reason: 'sold' }] };
    }
    case 'warehouse.tick':
      return payUpkeep(state, 'warehouses', (id) => warehouseById.get(id)?.rentPerDay ?? 0, (warehouseId) => ({ type: 'warehouse.closed', warehouseId, reason: 'unpaid' }));
  }
  return noop(state);
};
