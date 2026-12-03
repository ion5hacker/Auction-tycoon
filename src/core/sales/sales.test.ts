import { describe, it, expect } from 'vitest';
import { balance, carById, countryById, currencyById, dealerById } from '../../data';
import { baseLot, mkLot } from '../testing/bidKit';
import { createInitialState, type GameState } from '../state';
import type { Car } from '../logistics/types';
import { daySummary } from '../ledger';
import { applyAction, tickAll, type GameAction } from '../game';
import { acceptChance, askBlock, dealersSystem } from '../systems/dealers';
import { dealerCeiling, hasHiddenIssues, localValue } from './pricing';

const russia = countryById.get('russia')!;
const RATE = currencyById.get('RUB')!.baseRate;
const STEP = currencyById.get('RUB')!.askStep;
/** Рубли → иены по базовому курсу (в тестах курс ещё не дрейфовал). */
const yen = (local: number): number => Math.round(local * RATE);
const vadim = dealerById.get('dealer_vadim')!;
const DAY = balance.dayLengthMinutes * 60_000;

/** Hatch/suv/minivan model that Russia wants, bought for a known cost. */
const model = carById.get('tomowa_hybria')!;
const lotOf = (o: Parameters<typeof mkLot>[0] = {}) =>
  mkLot({ modelId: model.id, year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null }, ...o });

function arrivedCar(lot = lotOf(), cost = 900_000, fee = 120_000): Car {
  return {
    id: lot.id, lot, price: 800_000, cost, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
    shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee, insured: false },
  };
}
const world = (cars: Car[] = [arrivedCar()], over: Partial<GameState> = {}): GameState => ({
  ...createInitialState('sales', 0), garage: cars, ...over,
});
const run = (s: GameState, a: GameAction) => applyAction(s, a);
const open = (s: GameState) => run(s, { type: 'sale.open', carId: s.garage[0]!.id, dealerId: vadim.id }).state;
const ID = baseLot.id;

describe('цена дилера', () => {
  it('сходится с формулой: рынок × спрос × наценка / (1+пошлина)', () => {
    const lot = lotOf({ year: 2022 }); // 4 года — внутри предпочтительного возраста 3–5
    const v = localValue(lot, model, russia, '4');
    expect(v).toBe(Math.round((1_000_000 * model.demand.russia! * balance.sales.exportPremium) / (1 + russia.dutyRate)));
  });
  it('возраст вне диапазона и чужой класс снижают цену', () => {
    const fresh = localValue(lotOf({ year: 2022 }), model, russia, '4');
    expect(localValue(lotOf({ year: 2010 }), model, russia, '4')).toBeLessThan(fresh);
    const sedan = { ...model, class: 'sport' as const };
    expect(localValue(lotOf(), sedan, russia, '4')).toBeCloseTo(fresh * balance.sales.wrongClassFactor, -2);
  });
  it('нет спроса — цена 0; бюджет дилера ограничивает потолок', () => {
    expect(localValue(lotOf(), { ...model, demand: {} }, russia, '4')).toBe(0);
    const rich = lotOf({ marketPrice: 9_000_000 });
    expect(dealerCeiling(rich, model, russia, vadim, false, 0)).toBe(vadim.budget);
  });
  it('истинная оценка хуже заявленной → дилер, нашедший скрытое, платит меньше', () => {
    const lot = lotOf({ grade: '5', hidden: { trueGrade: '3.5', hiddenDefects: [], fraud: null } });
    expect(localValue(lot, model, russia, '3.5')).toBeLessThan(localValue(lot, model, russia, '5'));
    expect(hasHiddenIssues(lot)).toBe(true);
    expect(hasHiddenIssues(lotOf())).toBe(false);
  });
});

describe('торг с дилером', () => {
  it('открытие: предложение ниже потолка, потолок в пределах бюджета', () => {
    const s = open(world());
    const o = s.sales.offers[ID]!;
    expect(o.offer).toBeLessThan(o.ceiling);
    expect(o.currency).toBe('RUB');
    expect(yen(o.ceiling)).toBeLessThanOrEqual(vadim.budget + yen(STEP));
    expect(o.roundsLeft).toBe(balance.sales.rounds);
    expect(s.rng).not.toBe(world().rng);
  });
  it('нельзя продать машину, которая не прибыла или едет не в страну дилера', () => {
    const stock = { ...arrivedCar(), status: 'in_garage' as const };
    expect(open(world([stock])).sales.offers).toEqual({});
    const wrong = { ...arrivedCar(), shipment: { ...arrivedCar().shipment!, countryId: 'elsewhere' } };
    expect(open(world([wrong])).sales.offers).toEqual({});
  });
  it('второе открытие по той же машине ничего не меняет', () => {
    const s = open(world());
    expect(open(s)).toBe(s);
  });
  it('принять предложение: деньги, склад, журнал, прибыль, событие', () => {
    const s0 = open(world([arrivedCar()], { money: 1_000_000 }));
    const o = s0.sales.offers[ID]!;
    const r = run(s0, { type: 'sale.accept', carId: ID });
    expect(r.state.money).toBe(1_000_000 + yen(o.offer));
    expect(r.state.garage).toEqual([]);
    expect(r.state.sales.offers).toEqual({});
    expect(r.state.sales.stats).toEqual({ deals: 1, profit: yen(o.offer) - 900_000 - 120_000 });
    expect(r.state.sales.journal[0]).toMatchObject({ carId: ID, salePrice: yen(o.offer), currency: 'RUB', local: o.offer, rate: RATE, fxEffect: 0, cost: 900_000, freight: 120_000, dealerId: vadim.id });
    expect(r.events).toContainEqual({ type: 'car.sold', carId: ID, dealerId: 'dealer_vadim', price: yen(o.offer), profit: yen(o.offer) - 1_020_000 });
    expect(daySummary(r.state.ledger, 0)).toMatchObject({ revenue: yen(o.offer) });
  });
  it('цена не выше предложения запрещена; шаг цены — в валюте страны', () => {
    const s = open(world());
    const o = s.sales.offers[ID]!;
    expect(askBlock(s, ID, o.offer)).toBe('low');
    expect(askBlock(s, ID, o.offer + STEP + 1)).toBe('step');
    expect(askBlock(s, ID, o.offer + STEP)).toBeNull();
    expect(askBlock(s, 'nope', STEP)).toBe('none');
  });
  it('цена выше потолка: отказ, раунд потрачен, предложение не растёт', () => {
    const s = open(world());
    const o = s.sales.offers[ID]!;
    const r = run(s, { type: 'sale.ask', carId: ID, price: o.ceiling + 5 * STEP });
    expect(r.state.garage).toHaveLength(1);
    expect(r.state.sales.offers[ID]).toMatchObject({ offer: o.offer, roundsLeft: o.roundsLeft - 1 });
  });
  it('цена на потолке всегда отказ с повышением; в пределах — шанс по формуле', () => {
    expect(acceptChance(100, 80, 100)).toBe(0);
    expect(acceptChance(80, 80, 100)).toBe(1);
    expect(acceptChance(90, 80, 100)).toBeCloseTo(0.5);
    expect(acceptChance(101, 80, 100)).toBe(0);
  });
  it('отказы поднимают предложение к потолку, но не выше, и раунды заканчиваются', () => {
    let s = open(world());
    const o = s.sales.offers[ID]!;
    let last = o.offer;
    for (let i = 0; i < balance.sales.rounds; i++) {
      s = run(s, { type: 'sale.ask', carId: ID, price: o.ceiling }).state; // ровно потолок: шанс 0
      const cur = s.sales.offers[ID]!;
      expect(cur.offer).toBeGreaterThanOrEqual(last);
      expect(cur.offer).toBeLessThanOrEqual(o.ceiling);
      last = cur.offer;
    }
    expect(last).toBeGreaterThan(o.offer);
    expect(askBlock(s, ID, o.ceiling)).toBe('rounds');
    const after = run(s, { type: 'sale.ask', carId: ID, price: o.ceiling }).state;
    expect(after).toBe(s);
    // предложение дилера всё ещё можно принять
    expect(run(s, { type: 'sale.accept', carId: ID }).state.garage).toEqual([]);
  });
  it('торг детерминирован: те же входы — тот же итог', () => {
    const play = () => {
      let s = open(world());
      const o = s.sales.offers[ID]!;
      for (let i = 0; i < 3; i++) s = run(s, { type: 'sale.ask', carId: ID, price: o.offer + (20 + i) * STEP }).state;
      return s;
    };
    expect(play()).toEqual(play());
  });
  it('цена ниже потолка рано или поздно проходит, и сделка идёт по названной цене', () => {
    let hits = 0;
    for (let n = 0; n < 40; n++) {
      const s = open(world([arrivedCar(lotOf({ id: `x${n}` }))], { seed: `s${n}`, rng: n + 1 }));
      const o = Object.values(s.sales.offers)[0]!;
      const ask = o.offer + STEP;
      const r = run(s, { type: 'sale.ask', carId: o.carId, price: ask });
      if (r.state.garage.length === 0) {
        hits++;
        expect(r.state.sales.journal[0]).toMatchObject({ local: ask, salePrice: yen(ask) });
      }
    }
    expect(hits).toBeGreaterThan(30); // на один шаг выше предложения шанс ≈ 100%
  });
  it('нитпик: дилер находит скрытое не всегда и платит за найденное меньше', () => {
    const bad = lotOf({ grade: '5', hidden: { trueGrade: '3', hiddenDefects: [], fraud: null } });
    const found: number[] = [];
    const missed: number[] = [];
    for (let n = 0; n < 200; n++) {
      const s = open(world([arrivedCar({ ...bad, id: `n${n}` })], { rng: 1000 + n }));
      const o = Object.values(s.sales.offers)[0]!;
      (o.found ? found : missed).push(o.ceiling);
    }
    expect(found.length / 200).toBeGreaterThan(vadim.nitpick - 0.15);
    expect(found.length / 200).toBeLessThan(vadim.nitpick + 0.15);
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(found)).toBeLessThan(avg(missed) * 0.85);
  });
  it('предложение истекает по таймеру и не принимается после срока', () => {
    const s = open(world());
    const late = { ...s, clock: { ...s.clock, gameMs: s.sales.offers[ID]!.expiresAtMs } };
    expect(run(late, { type: 'sale.accept', carId: ID }).state).toBe(late);
    expect(askBlock(late, ID, 999_000_000)).toBe('expired');
    const swept = tickAll(late).state;
    expect(swept.sales.offers).toEqual({});
    expect(swept.garage).toHaveLength(1);
  });
  it('мусорное действие не ломает систему', () => {
    const s = world();
    expect(dealersSystem(s, { type: 'sale.nope' } as never).state).toBe(s);
  });
});

describe('книга учёта и сводка дня', () => {
  it('оплата, фрахт и продажа попадают в сводку своего дня', () => {
    const lot = lotOf();
    let s = world([], { money: 5_000_000, purchases: [{ lot, price: 800_000, cost: 900_000, wonAtMs: 0 }] });
    s = run(s, { type: 'pay.purchase', lotId: lot.id }).state;
    s = run(s, { type: 'ship.dispatch', carId: lot.id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state;
    const fee = s.garage[0]!.shipment!.fee;
    expect(daySummary(s.ledger, 0)).toEqual({ day: 0, purchases: 900_000, freight: fee, salaries: 0, office: 0, interest: 0, storage: 0, loans: 0, revenue: 0, net: -900_000 - fee });
    s = { ...s, clock: { ...s.clock, gameMs: DAY * 2 } };
    s = tickAll(s).state;
    s = run(s, { type: 'sale.open', carId: lot.id, dealerId: vadim.id }).state;
    const sold = run(s, { type: 'sale.accept', carId: lot.id }).state;
    expect(daySummary(sold.ledger, 2)).toMatchObject({ purchases: 0, freight: 0, revenue: sold.sales.journal[0]!.salePrice });
    expect(daySummary(sold.ledger, 0).purchases).toBe(900_000);
    expect(daySummary(sold.ledger, 1)).toMatchObject({ net: 0 });
  });
  it('старые записи вычищаются по ledgerKeepDays', () => {
    let s = world();
    s = { ...s, ledger: [{ atMs: 0, kind: 'sale', amount: 1, carId: 'a' }] };
    // Машина прибыла только что: хранение не набежало, в книге — одна запись о продаже.
    s = { ...s, clock: { ...s.clock, gameMs: DAY * (balance.sales.ledgerKeepDays + 2) }, garage: [{ ...arrivedCar(), idleSinceMs: DAY * (balance.sales.ledgerKeepDays + 2) }] };
    s = run(open(s), { type: 'sale.accept', carId: ID }).state;
    expect(s.ledger.map((e) => e.carId)).toEqual([ID]);
  });
  it('журнал ограничен journalLimit, свежие сделки сверху', () => {
    let s = world([]);
    for (let i = 0; i < balance.sales.journalLimit + 5; i++) {
      s = { ...s, garage: [arrivedCar(lotOf({ id: `j${i}` }))], sales: { ...s.sales, offers: {} } };
      s = run(open(s), { type: 'sale.accept', carId: `j${i}` }).state;
    }
    expect(s.sales.journal).toHaveLength(balance.sales.journalLimit);
    expect(s.sales.journal[0]!.carId).toBe(`j${balance.sales.journalLimit + 4}`);
    expect(s.sales.stats.deals).toBe(balance.sales.journalLimit + 5);
  });
});

describe('продажа и насыщение рынка', () => {
  it('сделка пополняет запас модели в стране; предел следующей такой же машины ниже', () => {
    const start = world([arrivedCar(lotOf({ id: 'm1' }))]);
    const first = open(start);
    const ceiling1 = first.sales.offers['m1']!.ceiling;
    const sold = run(first, { type: 'sale.accept', carId: 'm1' }).state;
    expect(sold.market.stock[`russia:${model.id}`]!.v).toBeCloseTo(1);
    // Same dice as the first showing: only the market differs.
    const second = open({ ...sold, garage: [arrivedCar(lotOf({ id: 'm2' }))], rng: start.rng });
    const ceiling2 = second.sales.offers['m2']!.ceiling;
    expect(ceiling2).toBeLessThan(ceiling1);
    expect(ceiling2 / ceiling1).toBeCloseTo(1 - balance.market.saturation.step, 2);
  });
});

describe('подвох при показе дилеру', () => {
  it('нашёл подвох — событие fraud.found (для сцены Оды); не нашёл — события нет', () => {
    let foundOnce = false;
    let missedOnce = false;
    for (let n = 0; n < 60 && !(foundOnce && missedOnce); n++) {
      const lot = lotOf({ id: `f${n}`, hidden: { trueGrade: '4', hiddenDefects: [], fraud: 'rolled_back_odometer' } });
      const s = world([arrivedCar(lot)], { rng: 500 + n });
      const r = run(s, { type: 'sale.open', carId: lot.id, dealerId: vadim.id });
      const ev = r.events.find((e) => e.type === 'fraud.found');
      if (r.state.sales.offers[lot.id]!.found) {
        foundOnce = true;
        expect(ev).toEqual({ type: 'fraud.found', carId: lot.id, dealerId: vadim.id, fraud: 'rolled_back_odometer' });
      } else {
        missedOnce = true;
        expect(ev).toBeUndefined();
      }
    }
    expect(foundOnce && missedOnce).toBe(true);
  });
});
