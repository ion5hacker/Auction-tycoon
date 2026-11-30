import { describe, it, expect } from 'vitest';
import { gameStateSchema } from '../../schemas/gameState';
import { availableMoney } from '../bidding/cost';
import { createInitialState, type GameState } from '../state';
import { financeSystem as pay } from './finance';
import { baseLot, mkLot, QUIET } from '../testing/bidKit';

/** Состояние с одной выигранной, но неоплаченной машиной. */
export function withPurchase(money = 3_000_000, price = 200_000, cost = 250_000): GameState {
  const s = createInitialState('f', 0);
  return { ...s, money, purchases: [{ lot: mkLot(QUIET), price, cost, paid: false, wonAtMs: 0 }] };
}
const id = baseLot.id;

describe('оплата покупки', () => {
  it('списывает полную стоимость, убирает долг, ставит машину на склад', () => {
    const r = pay(withPurchase(), { type: 'pay.purchase', lotId: id });
    expect(r.state.money).toBe(3_000_000 - 250_000);
    expect(r.state.purchases).toEqual([]);
    expect(r.state.garage).toHaveLength(1);
    expect(r.state.garage[0]).toMatchObject({ id, price: 200_000, cost: 250_000, status: 'in_garage', shipment: null });
    expect(r.state.garage[0]!.lot.hidden).toBeDefined(); // истинное состояние сохранено
    expect(r.events).toEqual([{ type: 'money.changed', delta: -250_000 }]);
  });

  it('доступные деньги не меняются от самой оплаты: долг превращается в списание', () => {
    const s = withPurchase();
    expect(availableMoney(pay(s, { type: 'pay.purchase', lotId: id }).state)).toBe(availableMoney(s));
  });

  it('не хватает денег — ничего не происходит', () => {
    const s = withPurchase(249_999);
    expect(pay(s, { type: 'pay.purchase', lotId: id }).state).toBe(s);
  });

  it('денег ровно впритык — хватает', () => {
    expect(pay(withPurchase(250_000), { type: 'pay.purchase', lotId: id }).state.money).toBe(0);
  });

  it('неизвестный лот и повторная оплата — ничего', () => {
    const s = withPurchase();
    expect(pay(s, { type: 'pay.purchase', lotId: 'nope' }).state).toBe(s);
    const paid = pay(s, { type: 'pay.purchase', lotId: id }).state;
    expect(pay(paid, { type: 'pay.purchase', lotId: id }).state).toBe(paid);
  });

  it('вход не мутируется, результат проходит схему сейва', () => {
    const s = withPurchase();
    const snap = structuredClone(s);
    const r = pay(s, { type: 'pay.purchase', lotId: id });
    expect(s).toEqual(snap);
    expect(gameStateSchema.safeParse(JSON.parse(JSON.stringify(r.state))).success).toBe(true);
  });
});
