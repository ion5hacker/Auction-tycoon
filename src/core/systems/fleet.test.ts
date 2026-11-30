import { describe, it, expect } from 'vitest';
import { auctions, balance, carrierById, carriers } from '../../data';
import { applyAction, tickAll } from '../game';
import { carrierFull, carrierLoad, cheapestRoute, routeOptions, shippingQuote } from '../logistics/quote';
import type { Car } from '../logistics/types';
import { daySummary } from '../ledger';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { fleetBuyBlock, fleetUpkeepPerDay } from './fleet';

const ship = carriers.find((c) => c.own)!;
const own = ship.own!;
const DAY = balance.dayLengthMinutes * 60_000;
const at = (s: GameState, d: number, frac = 0.5): GameState => ({ ...s, clock: { ...s.clock, gameMs: (d + frac) * DAY } });
const stock = (id: string): Car => ({ id, lot: mkLot({ id }), price: 1, cost: 1, boughtAtMs: 0, damage: 0, status: 'in_garage', shipment: null } as Car);
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('fleet', 0), money: 300_000_000, rank: 6, events: { active: [], generatedThroughDay: 100_000 }, ...over });
const owned = (over: Partial<GameState> = {}): GameState => ({ ...fresh(over), fleet: { owned: [ship.id], paidThroughDay: 0 } });
const dispatch = (s: GameState, carId: string, carrierId = ship.id, countryId = 'russia', portId = 'toyama') => applyAction(s, { type: 'ship.dispatch', carId, countryId, portId, carrierId });

describe('данные своего судна', () => {
  it('одно своё судно; дешевле и быстрее обычных; ранг 6; цвет на карте задан', () => {
    expect(carriers.filter((c) => c.own)).toHaveLength(1);
    for (const c of carriers.filter((x) => !x.own)) {
      expect(ship.freightMult).toBeLessThan(c.freightMult);
      expect(ship.damageRisk).toBeLessThan(c.damageRisk + 0.0001);
    }
    expect(own.requires.rank).toBe(6);
    expect(own.capacity).toBeGreaterThan(1);
  });
});

describe('покупка и продажа', () => {
  it('нужны ранг и деньги; покупка списывает цену и пишет в книгу; повторно нельзя', () => {
    expect(fleetBuyBlock(fresh({ rank: 5 }), ship.id)).toBe('locked');
    expect(fleetBuyBlock(fresh({ money: own.buyCost - 1 }), ship.id)).toBe('funds');
    expect(fleetBuyBlock(fresh(), 'nope')).toBe('unknown');
    const s0 = fresh();
    const r = applyAction(s0, { type: 'fleet.buy', carrierId: ship.id });
    expect(r.state.fleet.owned).toEqual([ship.id]);
    expect(r.state.money).toBe(s0.money - own.buyCost);
    expect(daySummary(r.state.ledger, 0).office).toBe(own.buyCost);
    expect(r.events).toContainEqual({ type: 'fleet.bought', carrierId: ship.id });
    expect(fleetBuyBlock(r.state, ship.id)).toBe('owned');
    expect(applyAction(r.state, { type: 'fleet.buy', carrierId: ship.id }).state).toBe(r.state);
  });
  it('продажа возвращает долю цены, но не пока на борту машины', () => {
    const s = dispatch(owned({ garage: [stock('a')] }), 'a').state;
    expect(applyAction(s, { type: 'fleet.sell', carrierId: ship.id }).state).toBe(s);
    const empty = owned();
    const r = applyAction(empty, { type: 'fleet.sell', carrierId: ship.id });
    expect(r.state.fleet.owned).toEqual([]);
    expect(r.state.money).toBe(empty.money + Math.round(own.buyCost * balance.office.refundShare));
  });
});

describe('содержание', () => {
  it('каждый игровой день, в том числе офлайн; в тот же день не повторяется; без судов ничего не меняется', () => {
    const bought = applyAction(at(fresh(), 3), { type: 'fleet.buy', carrierId: ship.id }).state;
    expect(tickAll(at(bought, 3, 0.9)).state.money).toBe(bought.money);
    const later = tickAll(at(bought, 6)).state;
    expect(later.money).toBe(bought.money - 3 * own.upkeepPerDay);
    expect(fleetUpkeepPerDay(bought)).toBe(own.upkeepPerDay);
    expect(tickAll(later).state.money).toBe(later.money);
    const none = at(fresh(), 9);
    expect(tickAll(none).state.fleet).toBe(none.fleet);
  });
  it('нет денег на содержание — судно теряется', () => {
    const r = tickAll({ ...at(owned(), 2), money: 0 });
    expect(r.state.fleet.owned).toEqual([]);
    expect(r.events).toContainEqual({ type: 'fleet.lost', carrierId: ship.id, reason: 'unpaid' });
  });
});

describe('рейсы на своём судне', () => {
  it('без покупки судна нет ни в вариантах маршрута, ни в смете', () => {
    expect(routeOptions('russia').some((o) => o.carrierId === ship.id)).toBe(false);
    expect(routeOptions('russia', fresh()).some((o) => o.carrierId === ship.id)).toBe(false);
    expect(routeOptions('russia', owned()).some((o) => o.carrierId === ship.id)).toBe(true);
    expect(shippingQuote(fresh(), { hallId: auctions[0]!.id, countryId: 'russia', portId: 'toyama', carrierId: ship.id })).toBeNull();
  });
  it('своё судно отходит сразу, фрахт дешевле, в пути быстрее обычного', () => {
    const s = at(owned(), 1, 0.37);
    const route = { hallId: auctions[0]!.id, countryId: 'russia', portId: 'toyama' };
    const mine = shippingQuote(s, { ...route, carrierId: ship.id })!;
    const tokai = shippingQuote(s, { ...route, carrierId: 'tokai_line' })!;
    expect(mine.waitMs).toBe(0);
    expect(mine.freight).toBeLessThan(tokai.freight);
    expect(mine.travelMs).toBeLessThan(tokai.travelMs);
    expect(cheapestRoute(s, route.hallId, 'russia')!.route.carrierId).toBe(ship.id);
  });
  it('вместимость: больше capacity машин одновременно не берёт; после прибытия место освобождается', () => {
    let s = owned({ garage: Array.from({ length: own.capacity + 1 }, (_, i) => stock(`c${i}`)) });
    for (let i = 0; i < own.capacity; i++) s = dispatch(s, `c${i}`).state;
    expect(carrierLoad(s, ship.id)).toBe(own.capacity);
    expect(carrierFull(s, ship.id)).toBe(true);
    expect(dispatch(s, `c${own.capacity}`).state).toBe(s);
    const arrivedAt = Math.max(...s.garage.map((c) => c.shipment?.arrivesAtMs ?? 0));
    const later = tickAll({ ...s, clock: { ...s.clock, gameMs: arrivedAt } }).state;
    expect(carrierFull(later, ship.id)).toBe(false);
    expect(dispatch(later, `c${own.capacity}`).state.garage.find((c) => c.id === `c${own.capacity}`)!.status).toBe('shipping');
  });
  it('обычных перевозчиков вместимость не ограничивает', () => {
    expect(carrierFull(fresh(), 'tokai_line')).toBe(false);
    expect(carrierById.get('tokai_line')!.own).toBeUndefined();
  });
});
