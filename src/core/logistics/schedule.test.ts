import { describe, expect, it } from 'vitest';
import { balance, carrierById, carriers, dealerById } from '../../data';
import { applyAction, tickAll } from '../game';
import { createInitialState, type GameState } from '../state';
import { mkLot, baseLot } from '../testing/bidKit';
import { nextDeparture, shippingQuote } from './quote';
import type { Car } from './types';

const MIN = 60_000;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('ship2', 0), money: 50_000_000, ...over });
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
const inGarage = (id: string, lot = baseLot): Car => ({ id, lot: { ...lot, id }, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null });
const route = (carrierId: string, portId = 'toyama') => ({ hallId: baseLot.hallId, countryId: 'russia', portId, carrierId });
const send = (s: GameState, carId: string, carrierId: string, portId = 'toyama') =>
  applyAction(s, { type: 'ship.dispatch', carId, countryId: 'russia', portId, carrierId }).state;

describe('расписание рейсов', () => {
  it('ближайший слот: ровно в слот — сразу, иначе до следующего', () => {
    expect(nextDeparture(10, 0)).toBe(0);
    expect(nextDeparture(10, 1)).toBe(10 * MIN);
    expect(nextDeparture(10, 10 * MIN)).toBe(10 * MIN);
    expect(nextDeparture(10, 10 * MIN + 1)).toBe(20 * MIN);
  });
  it('у перевозчиков разный ритм: экспресс быстрый, но редкий; эконом медленный, но частый', () => {
    const [tokai, hayate, kame] = ['tokai_line', 'hayate_express', 'kame_maru'].map((id) => carrierById.get(id)!);
    expect(hayate!.departEveryMinutes).toBeGreaterThan(tokai!.departEveryMinutes);
    expect(kame!.departEveryMinutes).toBeLessThan(tokai!.departEveryMinutes);
    expect(hayate!.timeMult).toBeLessThan(tokai!.timeMult);
    expect(kame!.timeMult).toBeGreaterThan(tokai!.timeMult);
  });
  it('смета: ожидание рейса и прибытие = вылет + время в пути; в слот ожидания нет', () => {
    const s = at(fresh(), 3 * MIN);
    const q = shippingQuote(s, route('tokai_line'))!;
    expect(q.waitMs).toBe(7 * MIN);
    expect(q.departsAtMs).toBe(10 * MIN);
    expect(q.arrivesAtMs).toBe(q.departsAtMs + q.travelMs);
    expect(shippingQuote(at(fresh(), 10 * MIN), route('tokai_line'))!.waitMs).toBe(0);
  });
  it('отправка в будущий рейс: деньги списаны сразу, вылет и прибытие — по слоту, до вылета машина не прибудет', () => {
    const car = inGarage('a');
    const s = at(fresh({ garage: [car] }), 3 * MIN);
    const q = shippingQuote(s, route('tokai_line'))!;
    const sent = send(s, 'a', 'tokai_line');
    expect(sent.money).toBe(s.money - q.total);
    expect(sent.garage[0]!.shipment).toMatchObject({ departedAtMs: 10 * MIN, arrivesAtMs: q.arrivesAtMs });
    expect(tickAll(at(sent, 10 * MIN)).state.garage[0]!.status).toBe('shipping');
    expect(tickAll(at(sent, q.arrivesAtMs)).state.garage[0]!.status).toBe('arrived');
  });
});

describe('повреждения при перевозке', () => {
  /** Сколько из n машин прибыло повреждёнными; у каждой свой id → свой бросок. */
  const damageStats = (carrierId: string, n: number, mod?: (s: GameState) => GameState) => {
    let damaged = 0;
    const sizes: number[] = [];
    for (let i = 0; i < n; i++) {
      const id = `d${i}`;
      let s = mod ? mod(fresh({ garage: [inGarage(id)] })) : fresh({ garage: [inGarage(id)] });
      s = send(s, id, carrierId);
      s = tickAll(at(s, s.garage[0]!.shipment!.arrivesAtMs)).state;
      const d = s.garage[0]!.damage;
      if (d > 0) {
        damaged++;
        sizes.push(d);
      }
    }
    return { share: damaged / n, sizes };
  };

  it('шанс повреждения близок к риску перевозчика; размер в границах баланса', () => {
    for (const c of carriers) {
      const { share, sizes } = damageStats(c.id, 600, c.own ? (s) => ({ ...s, fleet: { owned: [c.id], paidThroughDay: 0 } }) : undefined);
      expect(Math.abs(share - c.damageRisk), c.id).toBeLessThan(0.05);
      for (const d of sizes) {
        expect(d).toBeGreaterThanOrEqual(balance.logistics.damage.minShare);
        expect(d).toBeLessThanOrEqual(balance.logistics.damage.maxShare);
      }
    }
    expect(carrierById.get('kame_maru')!.damageRisk).toBeGreaterThan(carrierById.get('hayate_express')!.damageRisk);
  });
  it('перк «Бережная погрузка» снижает шанс на 40%', () => {
    const base = damageStats('kame_maru', 800).share;
    const careful = damageStats('kame_maru', 800, (s) => ({ ...s, perks: { owned: ['carrier_deal', 'careful_loading'] } })).share;
    expect(careful).toBeLessThan(base * 0.8);
    expect(Math.abs(careful - 0.25 * 0.6)).toBeLessThan(0.05);
  });
  it('повреждение даёт событие один раз и не зависит от частоты тиков (сид + машина)', () => {
    let id = '';
    let sent: GameState | null = null;
    for (let i = 0; i < 200 && !sent; i++) {
      const s0 = send(fresh({ garage: [inGarage(`e${i}`)] }), `e${i}`, 'kame_maru');
      if (tickAll(at(s0, s0.garage[0]!.shipment!.arrivesAtMs)).state.garage[0]!.damage > 0) {
        sent = s0;
        id = `e${i}`;
      }
    }
    expect(sent).not.toBeNull();
    const arrive = sent!.garage[0]!.shipment!.arrivesAtMs;
    // тикаем часто до прибытия и редко — результат тот же
    let often = sent!;
    for (let t = 0; t <= arrive; t += 30_000) often = tickAll(at(often, t)).state;
    often = tickAll(at(often, arrive)).state;
    const once = tickAll(at(sent!, arrive));
    expect(often.garage[0]!.damage).toBe(once.state.garage[0]!.damage);
    expect(once.events.filter((e) => e.type === 'ship.damaged')).toEqual([{ type: 'ship.damaged', shipId: id, damage: once.state.garage[0]!.damage }]);
    expect(tickAll(at(once.state, arrive + 5 * MIN)).events).toEqual([]);
  });
  it('целая машина: damage 0 и события нет', () => {
    let found = false;
    for (let i = 0; i < 100 && !found; i++) {
      const s = send(fresh({ garage: [inGarage(`f${i}`)] }), `f${i}`, 'hayate_express');
      const r = tickAll(at(s, s.garage[0]!.shipment!.arrivesAtMs));
      if (r.state.garage[0]!.damage === 0) {
        found = true;
        expect(r.events.some((e) => e.type === 'ship.damaged')).toBe(false);
      }
    }
    expect(found).toBe(true);
  });
});

describe('повреждение и цена продажи', () => {
  const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
  const arrived = (damage: number): Car => ({
    id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage, seized: null, status: 'arrived',
    shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false },
  });
  const open = (damage: number) =>
    applyAction(fresh({ garage: [arrived(damage)] }), { type: 'sale.open', carId: lot.id, dealerId: dealerById.get('dealer_vadim')!.id }).state.sales.offers[lot.id]!;

  it('потолок дилера снижается ровно на долю повреждения', () => {
    const whole = open(0);
    const hurt = open(0.1);
    expect(Math.abs(hurt.ceiling - Math.round((whole.ceiling * 0.9) / 1000) * 1000)).toBeLessThanOrEqual(1000);
    expect(hurt.ceiling).toBeLessThan(whole.ceiling);
  });
  it('но сам торг не меняется: придирки, раунды, срок, доля первого предложения', () => {
    const whole = open(0);
    const hurt = open(0.12);
    expect(hurt.found).toBe(whole.found);
    expect(hurt.roundsLeft).toBe(whole.roundsLeft);
    expect(hurt.expiresAtMs).toBe(whole.expiresAtMs);
    expect(Math.abs(hurt.offer / hurt.ceiling - whole.offer / whole.ceiling)).toBeLessThan(0.002);
  });
});
