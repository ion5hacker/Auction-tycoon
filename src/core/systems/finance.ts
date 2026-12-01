import { addLedger } from '../ledger';
import type { GameEvent } from '../events';
import { noop, type System } from './types';

export type FinanceAction = { type: 'pay.purchase'; lotId: string };

/**
 * Финансы. Пока: оплата выигранной машины. Списывается полная стоимость
 * (ставка + сборы + рисайкл + комиссия), машина переезжает на склад.
 * Кредиты, расходы и отчёт — Этап 2.
 */
export const financeSystem: System<FinanceAction> = (state, action) => {
  if (action?.type !== 'pay.purchase') return noop(state);
  const p = state.purchases.find((x) => x.lot.id === action.lotId);
  if (!p || state.money < p.cost) return noop(state);
  const events: GameEvent[] = [{ type: 'money.changed', delta: -p.cost }];
  const now = state.clock.gameMs;
  return {
    state: addLedger({
      ...state,
      money: state.money - p.cost,
      purchases: state.purchases.filter((x) => x !== p),
      garage: [
        ...state.garage,
        { id: p.lot.id, lot: p.lot, price: p.price, cost: p.cost, boughtAtMs: now, damage: 0, seized: null, status: 'in_garage', shipment: null },
      ],
    }, { atMs: now, kind: 'purchase', amount: -p.cost, carId: p.lot.id }),
    events,
  };
};
