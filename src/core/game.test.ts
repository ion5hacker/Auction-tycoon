import { describe, it, expect } from 'vitest';
import { shippingQuote } from './logistics/quote';
import { applyAction, tickAll } from './game';
import { createInitialState } from './state';
import { at, BUSY, hall, mkLot, play, started } from './testing/bidKit';
import { availableMoney } from './bidding/cost';

describe('роутер действий', () => {
  it('неизвестное действие и null ничего не меняют', () => {
    const s = createInitialState('g', 0);
    expect(applyAction(s, { type: 'x.y' } as never).state).toBe(s);
    expect(applyAction(s, null as never).state).toBe(s);
  });

  it('tickAll без активности возвращает то же состояние', () => {
    const s = createInitialState('g', 0);
    const r = tickAll(s);
    expect(r.state).toBe(s);
    expect(r.events).toEqual([]);
  });
});

describe('сквозной путь: торги → оплата → склад → судно → прибытие', () => {
  it('деньги и статусы сходятся на каждом шаге', () => {
    // 1. выигрываем лот лимитом
    const lot = mkLot({ ...BUSY, reserve: null });
    const won = play(started(lot, 'e2e', undefined, 2_000_000), 250).s;
    expect(won.purchases).toHaveLength(1);
    const { cost, price } = won.purchases[0]!;
    expect(won.money).toBe(createInitialState('e2e', 0).money); // торги деньги не трогают
    expect(availableMoney(won)).toBe(won.money - cost);

    // 2. оплата
    const paid = applyAction(won, { type: 'pay.purchase', lotId: lot.id }).state;
    expect(paid.money).toBe(won.money - cost);
    expect(paid.purchases).toEqual([]);
    expect(paid.garage[0]).toMatchObject({ status: 'in_garage', price });
    expect(availableMoney(paid)).toBe(paid.money);

    // 3. отправка в Россию
    const t0 = 100_000;
    const quote = shippingQuote(at(paid, t0), { hallId: hall.id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' })!;
    const fee = quote.total;
    const sent = applyAction(at(paid, t0), { type: 'ship.dispatch', carId: lot.id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state;
    expect(sent.money).toBe(paid.money - fee);
    expect(sent.garage[0]!.status).toBe('shipping');

    // 4. ждём и прибываем; события доходят
    const early = tickAll(at(sent, quote.arrivesAtMs - 1));
    expect(early.state.garage[0]!.status).toBe('shipping');
    const late = tickAll(at(sent, quote.arrivesAtMs));
    expect(late.state.garage[0]!.status).toBe('arrived');
    expect(late.events.filter((e) => e.type === 'ship.arrived')).toEqual([{ type: 'ship.arrived', shipId: lot.id }]);
    // итого потрачено: полная стоимость покупки + доставка
    expect(late.state.money).toBe(createInitialState('e2e', 0).money - cost - fee);
  });
});
