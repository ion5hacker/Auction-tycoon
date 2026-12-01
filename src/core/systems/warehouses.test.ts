import { describe, it, expect } from 'vitest';
import { auctions, balance, portById, warehouseById, warehouses } from '../../data';
import { statMod } from '../effects';
import { applyAction, tickAll } from '../game';
import { shippingQuote } from '../logistics/quote';
import { daySummary } from '../ledger';
import { createInitialState, type GameState } from '../state';
import { hasWarehouseAt, warehouseRentPerDay } from '../warehouses/info';

const DAY = balance.dayLengthMinutes * 60_000;
const w = warehouseById.get('warehouse_yokohama')!;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('wh', 0), money: 100_000_000, rank: 5, events: { active: [], generatedThroughDay: 100_000 }, ...over });
const at = (s: GameState, d: number, frac = 0.5): GameState => ({ ...s, clock: { ...s.clock, gameMs: (d + frac) * DAY } });
const buy = (s: GameState, id = w.id) => applyAction(s, { type: 'warehouse.buy', warehouseId: id });
/** Йокогама обслуживает США и Великобританию, Тояма — Россию: берём страну, которая реально ходит через порт. */
const route = (portId: string) => ({ hallId: auctions[0]!.id, countryId: portId === 'yokohama' ? 'usa' : 'russia', portId, carrierId: 'tokai_line' });

describe('данные складов', () => {
  it('по складу на порт; порты существуют; эффекты скидок; закрыты рангом 5', () => {
    expect(warehouses.map((x) => x.portId).sort()).toEqual([...new Set(warehouses.map((x) => x.portId))].sort());
    for (const x of warehouses) {
      expect(portById.has(x.portId), x.id).toBe(true);
      expect(x.requires.rank).toBe(5);
      expect(x.effects.some((e) => e.stat === 'portFee' && e.mod === -1)).toBe(true);
    }
  });
});

describe('покупка и продажа', () => {
  it('нужен ранг и деньги; покупка списывает цену, пишет в книгу, шлёт событие; повторно нельзя', () => {
    const low = fresh({ rank: 4 });
    expect(buy(low).state).toBe(low);
    const poor = fresh({ money: w.buyCost - 1 });
    expect(buy(poor).state).toBe(poor);
    const s0 = fresh();
    const r = buy(s0);
    expect(r.state.warehouses.owned).toEqual([w.id]);
    expect(r.state.money).toBe(s0.money - w.buyCost);
    expect(daySummary(r.state.ledger, 0).office).toBe(w.buyCost);
    expect(r.events).toContainEqual({ type: 'warehouse.bought', warehouseId: w.id });
    expect(buy(r.state).state).toBe(r.state);
    expect(buy(s0, 'nope').state).toBe(s0);
  });
  it('продажа возвращает долю цены и снимает эффекты', () => {
    const bought = buy(fresh()).state;
    const r = applyAction(bought, { type: 'warehouse.sell', warehouseId: w.id });
    expect(r.state.warehouses.owned).toEqual([]);
    expect(r.state.money).toBe(bought.money + Math.round(w.buyCost * balance.office.refundShare));
    expect(applyAction(r.state, { type: 'warehouse.sell', warehouseId: w.id }).state).toBe(r.state);
  });
});

describe('аренда', () => {
  it('списывается каждый игровой день, в том числе за офлайн-дни; в день покупки — нет', () => {
    const bought = buy(at(fresh(), 3)).state;
    const same = tickAll(at(bought, 3, 0.9)).state;
    expect(same.money).toBe(bought.money);
    const later = tickAll(at(bought, 6));
    expect(later.state.money).toBe(bought.money - 3 * w.rentPerDay);
    expect(warehouseRentPerDay(bought)).toBe(w.rentPerDay);
    expect(tickAll(later.state).state.money).toBe(later.state.money); // тот же день — не списывается
  });
  it('нет денег на аренду — склад закрывается; скидки исчезают', () => {
    const bought = buy(at(fresh(), 3)).state;
    const broke = { ...at(bought, 5), money: 0 };
    const r = tickAll(broke);
    expect(r.state.warehouses.owned).toEqual([]);
    expect(r.events).toContainEqual({ type: 'warehouse.closed', warehouseId: w.id, reason: 'unpaid' });
    expect(hasWarehouseAt(r.state, w.portId)).toBe(false);
  });
  it('без складов тик состояния не меняет', () => {
    const s = at(fresh(), 10);
    expect(tickAll(s).state.warehouses).toBe(s.warehouses);
  });
});

describe('скидки действуют только в своём порту', () => {
  const sBare = fresh();
  const sOwn = buy(fresh()).state;
  it('порт склада: сбор отменён, перегон −30%, фрахт — скидка из данных; общие множители не затронуты', () => {
    const a = shippingQuote(sBare, route('yokohama'))!;
    const b = shippingQuote(sOwn, route('yokohama'))!;
    expect(b.portFee).toBe(0);
    expect(b.transfer).toBe(Math.round(a.transfer * 0.7));
    const freightMod = warehouseById.get('warehouse_yokohama')!.effects.find((e) => e.stat === 'freight')!.mod;
    expect(b.freight).toBe(Math.round(a.freight * (1 + freightMod)));
    expect(b.total).toBeLessThan(a.total);
    expect(statMod(sOwn, 'freight')).toBe(1);
    expect(statMod(sOwn, 'portFee')).toBe(1);
  });
  it('другой порт — цена как без склада', () => {
    expect(shippingQuote(sOwn, route('toyama'))).toEqual(shippingQuote(sBare, route('toyama')));
    expect(statMod(sOwn, 'portFee', { port: 'toyama' })).toBe(1);
    expect(statMod(sOwn, 'portFee', { port: 'yokohama' })).toBe(0);
  });
});
