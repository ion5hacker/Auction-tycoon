import { describe, it, expect } from 'vitest';
import { balance, cars, dealerById } from '../../data';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { mkLot } from '../testing/bidKit';
import { createInitialState, type GameState } from '../state';
import { trustOf } from '../dealers/trust';
import { gradeAtLeast, matchesOrder, orderPayout } from '../orders/match';
import { newOrders, orderPrice } from '../orders/generate';
import type { Order } from '../sales/types';

const cfg = balance.orders;
const DAY = balance.dayLengthMinutes * 60_000;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('orders', 0), money: 10_000_000, ...over });
const withTrust = (s: GameState, dealerId: string, trust: number): GameState => ({ ...s, trust: { ...s.trust, [dealerId]: trust } });
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });

const order = (over: Partial<Order> = {}): Order => ({ id: 'ord1', dealerId: 'dealer_vadim', carClass: 'hatch', minGrade: '4', price: 1_000_000, createdAtMs: 0, deadlineMs: 3 * DAY, ...over });
const hatch = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4.5', marketPrice: 900_000, hidden: { trueGrade: '4.5', hiddenDefects: [] } });
const arrived = (over: Partial<Car> = {}, lot = hatch): Car => ({
  id: 'c1', lot: { ...lot, id: 'c1' }, price: 1, cost: 600_000, boughtAtMs: 0, damage: 0, status: 'arrived',
  shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000 },
  ...over,
});
const withOrder = (o: Order = order(), car: Car = arrived()): GameState => withTrust(fresh({ garage: [car], orders: { open: [o], nextId: 2, generatedThroughDay: 0 } }), o.dealerId, 20);
const fulfill = (s: GameState, orderId = 'ord1', carId = 'c1') => applyAction(s, { type: 'order.fulfill', orderId, carId });

describe('данные заказов', () => {
  it('оценки заказов есть в порядке оценок и в множителях цены', () => {
    for (const g of cfg.grades) {
      expect(balance.lots.gradeOrder).toContain(g);
      expect(balance.market.gradeMultiplier[g]).toBeGreaterThan(0);
    }
    expect(cfg.deadlineDays.min).toBeLessThanOrEqual(cfg.deadlineDays.max);
  });
  it('оценки сравниваются по порядку: S лучше 4, 3 хуже 4, неизвестная не подходит', () => {
    expect(gradeAtLeast('S', '4')).toBe(true);
    expect(gradeAtLeast('4', '4')).toBe(true);
    expect(gradeAtLeast('3.5', '4')).toBe(false);
    expect(gradeAtLeast('??', '4')).toBe(false);
  });
});

describe('генерация заказов', () => {
  const day1 = (s: GameState) => at(s, DAY);
  it('дилер с нулевым доверием заказов не даёт', () => {
    for (let i = 0; i < 20; i++) expect(newOrders(day1(fresh({ seed: `z${i}` })), 1)).toEqual([]);
  });
  it('доверенный дилер даёт заказ на класс, который его страна берёт; цена и срок по данным', () => {
    let found: Order | undefined;
    for (let i = 0; i < 30 && !found; i++) found = newOrders(day1(withTrust(fresh({ seed: `g${i}` }), 'dealer_vadim', cfg.minTrust)), 1).find((o) => o.dealerId === 'dealer_vadim');
    expect(found).toBeDefined();
    const o = found!;
    expect(cars.some((m) => m.class === o.carClass && (m.demand.russia ?? 0) > 0)).toBe(true);
    expect(cfg.grades).toContain(o.minGrade);
    expect(o.price).toBe(orderPrice(o.carClass, o.minGrade));
    expect(o.deadlineMs).toBeGreaterThanOrEqual((1 + cfg.deadlineDays.min) * DAY);
    expect(o.deadlineMs).toBeLessThanOrEqual((1 + cfg.deadlineDays.max) * DAY);
  });
  it('тик раз в день: повторный тик того же дня ничего не добавляет; результат от сида и дня, не от числа тиков', () => {
    let s = withTrust(fresh({ seed: 'det' }), 'dealer_vadim', 50);
    s = { ...s, orders: { ...s.orders, generatedThroughDay: -1 } };
    const a = tickAll(at(s, DAY)).state;
    const b = tickAll(at(a, DAY + 1000)).state;
    expect(b.orders).toEqual(a.orders);
    expect(a.orders.generatedThroughDay).toBe(1);
    expect(tickAll(at(s, DAY)).state.orders).toEqual(a.orders);
  });
  it('лимиты: не больше maxOpenPerDealer на дилера', () => {
    let s = withTrust(fresh({ seed: 'lim' }), 'dealer_vadim', 90);
    for (let d = 1; d <= 30; d++) s = tickAll(at(s, d * DAY + 1)).state;
    // просрочки удаляют заказы, но одновременно открытых на дилера не больше лимита
    expect(s.orders.open.filter((o) => o.dealerId === 'dealer_vadim').length).toBeLessThanOrEqual(cfg.maxOpenPerDealer);
    expect(s.orders.open.length).toBeLessThanOrEqual(cfg.maxOpen);
  });
});

describe('выполнение заказа', () => {
  it('подходящая машина: цена фиксирована, торга нет; доверие растёт сильнее обычной сделки; опыт идёт', () => {
    const s0 = withOrder();
    const r = fulfill(s0);
    expect(r.state.orders.open).toEqual([]);
    expect(r.state.garage).toEqual([]);
    expect(r.state.money).toBe(s0.money + 1_000_000);
    expect(trustOf(r.state, 'dealer_vadim')).toBe(20 + balance.trust.gainPerSale + cfg.trustGain);
    expect(r.state.sales.journal[0]).toMatchObject({ salePrice: 1_000_000, currency: 'JPY', profit: 1_000_000 - 600_000 - 100_000 });
    expect(r.events.map((e) => e.type)).toEqual(expect.arrayContaining(['car.sold', 'order.done', 'money.changed']));
    expect(r.state.xp).toBeGreaterThan(s0.xp);
  });
  it('повреждение при перевозке снижает выплату', () => {
    const car = arrived({ damage: 0.2 });
    expect(orderPayout(car, order())).toBe(800_000);
    expect(fulfill(withOrder(order(), car)).state.money).toBe(10_000_000 + 800_000);
  });
  it('не подходит по листу — действие отклонено, ничего не меняется', () => {
    const s = withOrder(order({ carClass: 'suv' }));
    expect(fulfill(s).state).toBe(s);
    const lowGrade = mkLot({ ...hatch, grade: '3.5', hidden: { trueGrade: '3.5', hiddenDefects: [] } });
    const s2 = withOrder(order(), arrived({}, lowGrade));
    expect(fulfill(s2).state).toBe(s2);
    const wrongCountry = arrived({ shipment: { ...arrived().shipment!, countryId: 'mongolia' } });
    expect(matchesOrder(wrongCountry, order())).toBe(false);
    const onShip = arrived({ status: 'shipping' as Car['status'] });
    expect(matchesOrder(onShip, order())).toBe(false);
  });
  it('после срока выполнить нельзя', () => {
    const s = at(withOrder(), 3 * DAY);
    expect(fulfill(s).state).toBe(s);
  });
  it('«привёз не то»: по листу 4.5, на деле 3.5 — заказ потерян, доверие падает, машина остаётся', () => {
    const lie = mkLot({ ...hatch, grade: '4.5', hidden: { trueGrade: '3.5', hiddenDefects: [] } });
    const s0 = withOrder(order(), arrived({}, lie));
    const r = fulfill(s0);
    expect(r.state.orders.open).toEqual([]);
    expect(r.state.garage).toHaveLength(1);
    expect(r.state.money).toBe(s0.money);
    expect(trustOf(r.state, 'dealer_vadim')).toBe(20 - cfg.trustLossWrong);
    expect(r.events).toEqual([{ type: 'order.failed', orderId: 'ord1', reason: 'wrong' }]);
  });
  it('задержка оплаты дилера действует и для заказов', () => {
    const bat = dealerById.get('dealer_bat')!;
    const o = order({ dealerId: bat.id });
    const car = arrived({ shipment: { ...arrived().shipment!, countryId: 'mongolia' } });
    const r = fulfill(withOrder(o, car));
    expect(r.state.money).toBe(10_000_000);
    expect(r.state.receivables).toHaveLength(1);
  });
});

describe('просрочка', () => {
  it('заказ после срока исчезает, доверие падает, но не ниже нуля', () => {
    const s = withTrust(at(withOrder(), 3 * DAY), 'dealer_vadim', 2);
    const r = tickAll(s);
    expect(r.state.orders.open.some((o) => o.id === 'ord1')).toBe(false);
    expect(trustOf(r.state, 'dealer_vadim')).toBe(0);
    expect(r.events).toContainEqual({ type: 'order.failed', orderId: 'ord1', reason: 'expired' });
  });
  it('до срока заказ живёт', () => {
    const r = tickAll(at(withOrder(), 3 * DAY - 1));
    expect(r.state.orders.open.some((o) => o.id === 'ord1')).toBe(true);
    expect(trustOf(r.state, 'dealer_vadim')).toBe(20);
  });
});
