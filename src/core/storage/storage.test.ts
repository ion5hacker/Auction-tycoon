import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { DAY_MS } from '../day';
import { daySummary } from '../ledger';
import { applyAction } from '../game';
import type { Car } from '../logistics/types';
import { closeDeal } from '../sales/deal';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { idleDays, idleSince, paidDays, storageBilling, storageDue, storageOwed, storagePerDay, storageRate } from './info';

const cfg = balance.storage;
const ship = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false };
const car = (id: string, o: Partial<Car> = {}): Car => ({
  id, lot: mkLot({ id, modelId: 'tomowa_hybria', year: 2022, grade: '4' }), price: 800_000, cost: 900_000, boughtAtMs: 0, idleSinceMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null, ...o,
});
const arrived = (id: string, o: Partial<Car> = {}) => car(id, { status: 'arrived', shipment: ship, ...o });
const at = (days: number, garage: Car[], over: Partial<GameState> = {}): GameState => {
  const s = createInitialState('storage', 0);
  return { ...s, garage, clock: { ...s.clock, gameMs: days * DAY_MS }, ...over };
};

describe('сколько стоит хранение', () => {
  it('бесплатные дни, потом цена дня; в Японии и за рубежом — свои ставки', () => {
    const s = at(cfg.freeDays + 2, [car('g'), arrived('a')]);
    const [g, a] = s.garage as [Car, Car];
    expect(idleDays(s, g)).toBe(cfg.freeDays + 2);
    expect(paidDays(s, g)).toBe(2);
    expect(storageRate(s, g)).toBe(cfg.japanPerDay);
    expect(storageRate(s, a)).toBe(cfg.abroadPerDay);
    expect(storageDue(s, g)).toBe(2 * cfg.japanPerDay);
    expect(storageDue(s, a)).toBe(2 * cfg.abroadPerDay);
    expect(storageOwed(s)).toBe(2 * (cfg.japanPerDay + cfg.abroadPerDay));
    expect(storagePerDay(s)).toBe(cfg.japanPerDay + cfg.abroadPerDay);
  });
  it('в бесплатные дни ничего не набегает; машина в пути не стоит', () => {
    const s = at(cfg.freeDays - 1, [car('g'), car('s', { status: 'shipping', shipment: ship })]);
    expect(storageDue(s, s.garage[0]!)).toBe(0);
    expect(storageBilling(s, s.garage[0]!)).toBe(false);
    expect(idleSince(s.garage[1]!)).toBeNull();
    expect(storageDue(s, s.garage[1]!)).toBe(0);
    expect(storagePerDay(s)).toBe(0);
  });
  it('без поля простоя — от оплаты (склад) или прибытия (за рубежом)', () => {
    expect(idleSince(car('g', { idleSinceMs: undefined, boughtAtMs: 7 }))).toBe(7);
    expect(idleSince(arrived('a', { idleSinceMs: undefined, shipment: { ...ship, arrivesAtMs: 9 } }))).toBe(9);
  });
  it('свой склад в порту — хранение в Японии бесплатно; филиал в стране — вдвое дешевле за рубежом', () => {
    const s = at(cfg.freeDays + 5, [car('g'), arrived('a')], {
      warehouses: { owned: ['warehouse_toyama'], paidThroughDay: 99 },
      branches: { owned: ['branch_russia'], paidThroughDay: 99 },
    });
    expect(storageRate(s, s.garage[0]!)).toBe(0);
    expect(storageDue(s, s.garage[0]!)).toBe(0);
    expect(storageRate(s, s.garage[1]!)).toBe(Math.round(cfg.abroadPerDay * 0.5));
  });
});

describe('когда хранение платится', () => {
  it('оплата выигранной машины начинает простой; прибытие — новый простой с момента прибытия', () => {
    const s0 = createInitialState('st', 0);
    const lot = mkLot({ id: 'p' });
    const s = { ...s0, clock: { ...s0.clock, gameMs: 5_000 }, purchases: [{ lot, price: 1, cost: 1 }] } as GameState;
    expect(applyAction(s, { type: 'pay.purchase', lotId: 'p' }).state.garage[0]!.idleSinceMs).toBe(5_000);
    const sailing = at(10, [car('x', { status: 'shipping', shipment: { ...ship, arrivesAtMs: 3 * DAY_MS }, idleSinceMs: 0 })]);
    const landed = applyAction(sailing, { type: 'ship.tick' }).state.garage[0]!;
    expect(landed.status).toBe('arrived');
    expect(landed.idleSinceMs).toBe(3 * DAY_MS);
  });
  it('отправка со склада: хранение оплачивается вместе с фрахтом, статья «хранение» в книге и в сводке дня', () => {
    const days = cfg.freeDays + 4;
    const s = at(days, [car('g')]);
    const due = 4 * cfg.japanPerDay;
    const r = applyAction(s, { type: 'ship.dispatch', carId: 'g', countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' });
    const sent = r.state.garage[0]!;
    expect(sent.status).toBe('shipping');
    expect(sent.shipment!.storage).toBe(due);
    expect(r.state.money).toBe(s.money - sent.shipment!.fee - due);
    expect(r.state.ledger.filter((e) => e.kind === 'storage').map((e) => e.amount)).toEqual([-due]);
    expect(daySummary(r.state.ledger, days).storage).toBe(due);
  });
  it('не хватает на фрахт и хранение — машина не уходит', () => {
    const s = at(cfg.freeDays + 4, [car('g')]);
    const fee = applyAction(s, { type: 'ship.dispatch', carId: 'g', countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state.garage[0]!.shipment!.fee;
    const poor = { ...s, money: fee + 4 * cfg.japanPerDay - 1 };
    expect(applyAction(poor, { type: 'ship.dispatch', carId: 'g', countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state).toBe(poor);
  });
  it('продажа: хранение за рубежом удерживается из оплаты, японское — уже уплачено; оба — в прибыли сделки', () => {
    const s = at(cfg.freeDays + 3, [arrived('a', { shipment: { ...ship, storage: 5_000 } })]);
    const abroad = 3 * cfg.abroadPerDay;
    const r = closeDeal(s, 'a', 'dealer_vadim', 'JPY', 2_000_000);
    expect(r.state.money).toBe(s.money + 2_000_000 - abroad);
    expect(r.events).toContainEqual({ type: 'money.changed', delta: 2_000_000 - abroad });
    const deal = r.state.sales.journal[0]!;
    expect(deal.storage).toBe(5_000 + abroad);
    expect(deal.profit).toBe(2_000_000 - 900_000 - 100_000 - 5_000 - abroad);
    expect(r.state.ledger.filter((e) => e.kind === 'storage').map((e) => e.amount)).toEqual([-abroad]);
  });
  it('дилер платит позже — хранение удерживается в день оплаты', () => {
    const s = at(cfg.freeDays + 2, [arrived('a')]);
    const abroad = 2 * cfg.abroadPerDay;
    const sold = closeDeal(s, 'a', 'dealer_otieno', 'JPY', 1_500_000).state;
    expect(sold.money).toBe(s.money);
    expect(sold.receivables[0]!.storage).toBe(abroad);
    const later = { ...sold, clock: { ...sold.clock, gameMs: sold.receivables[0]!.dueAtMs } };
    const paid = applyAction(later, { type: 'sale.tick' }).state;
    expect(paid.money).toBe(s.money + 1_500_000 - abroad);
    expect(paid.ledger.filter((e) => e.kind === 'storage').map((e) => e.amount)).toEqual([-abroad]);
  });
  it('хранение не больше выручки: дешёвая машина, простоявшая долго, не уводит деньги в минус', () => {
    const s = at(cfg.freeDays + 1000, [arrived('a')], { money: 0 });
    const r = closeDeal(s, 'a', 'dealer_vadim', 'JPY', 10_000);
    expect(r.state.money).toBe(0);
  });
  it('оставить себе: хранение оплачивается, не хватает денег — нельзя', () => {
    const s = at(cfg.freeDays + 2, [arrived('a')]);
    const due = 2 * cfg.abroadPerDay;
    const kept = applyAction(s, { type: 'collection.keep', carId: 'a' }).state;
    expect(kept.collection.cars).toHaveLength(1);
    expect(kept.money).toBe(s.money - due);
    const poor = { ...s, money: due - 1 };
    expect(applyAction(poor, { type: 'collection.keep', carId: 'a' }).state).toBe(poor);
  });
});
