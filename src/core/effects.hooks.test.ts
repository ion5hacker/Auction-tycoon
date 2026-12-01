import { afterEach, describe, expect, it } from 'vitest';
import { carById, countryById, dealerById } from '../data';
import { effectSchema, STATS, type Effect } from '../schemas/common';
import { acceptChance } from './bidding/negotiation';
import { collectEffects, effectSources, statMod } from './effects';
import type { Car } from './logistics/types';
import { applyAction } from './game';
import { createInitialState, type GameState } from './state';
import { shippingQuote } from './logistics/quote';
import { act, baseLot, costsAt, hall, mkLot, play, QUIET, session, started } from './testing/bidKit';

/** Подключает временный источник эффектов; afterEach его снимает. */
const builtin = [...effectSources];
const give = (...effects: Effect[]) => effectSources.push(() => effects);
afterEach(() => void effectSources.splice(0, effectSources.length, ...builtin));

const fresh = (): GameState => createInitialState('fx', 0);
const russia = countryById.get('russia')!;

describe('каталог статов и схема', () => {
  it('известный стат проходит, опечатка — нет', () => {
    for (const stat of STATS) expect(effectSchema.safeParse({ stat, mod: -0.1 }).success, stat).toBe(true);
    expect(effectSchema.safeParse({ stat: 'auctionFe', mod: -0.1 }).success).toBe(false);
  });
});

describe('сборка эффектов', () => {
  it('без источников все множители равны 1 (надбавка доски объявлений — только для машины под объявление)', () => {
    expect(collectEffects(fresh()).filter((e) => !e.notice)).toEqual([]);
    for (const stat of STATS) expect(statMod(fresh(), stat), stat).toBe(1);
  });
  it('моды из нескольких источников суммируются; множитель не уходит ниже 0', () => {
    give({ stat: 'freight', mod: -0.3 });
    give({ stat: 'freight', mod: -0.2 }, { stat: 'salePrice', mod: 0.1 });
    expect(statMod(fresh(), 'freight')).toBeCloseTo(0.5);
    expect(statMod(fresh(), 'salePrice')).toBeCloseTo(1.1);
    give({ stat: 'freight', mod: -5 });
    expect(statMod(fresh(), 'freight')).toBe(0);
  });
});

describe('auctionFee', () => {
  it('режет аукционный сбор (фикс и долю), но не рисайкл и не комиссию посредника', () => {
    const before = costsAt(1);
    give({ stat: 'auctionFee', mod: -0.5 });
    const after = costsAt(1);
    expect(after.flat).toBe(Math.round(before.flat / 2));
    expect(after.rate).toBeCloseTo(before.rate / 2);
    expect(after.recycle).toBe(before.recycle);
    expect(after.commission).toBe(before.commission);
  });
});

describe('freight', () => {
  it('меняет фрахт страны, но не перегон зала; оплата при отправке берёт новую цену', () => {
    const route = { hallId: baseLot.hallId, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' };
    const base = shippingQuote(fresh(), route)!;
    give({ stat: 'freight', mod: -0.5 });
    const q = shippingQuote(fresh(), route)!;
    const fee = q.total;
    expect(q.freight).toBe(russia.freightFee / 2);
    expect(q.transfer).toBe(base.transfer); // перегон эффект не режет
    expect(fee).toBe(base.transfer + base.portFee + russia.freightFee / 2);
    const car: Car = { id: baseLot.id, lot: baseLot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null };
    const s = applyAction({ ...fresh(), garage: [car] }, { type: 'ship.dispatch', carId: car.id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state;
    expect(s.money).toBe(fresh().money - fee);
    expect(s.garage[0]!.shipment!.fee).toBe(fee);
  });
});

describe('timerSeconds', () => {
  it('продление таймера лота зависит от эффекта (+20% от 5 с = 6 с)', () => {
    expect(session(started(mkLot(QUIET))).resetMs).toBe(hall.timerResetSeconds * 1000);
    give({ stat: 'timerSeconds', mod: 0.2 });
    expect(session(started(mkLot(QUIET))).resetMs).toBe(hall.timerResetSeconds * 1200);
  });
});

describe('negotiationChance', () => {
  it('множитель масштабирует шанс и не превышает 100%', () => {
    expect(acceptChance(350_000, 400_000, 2)).toBeCloseTo(2 * acceptChance(350_000, 400_000));
    expect(acceptChance(350_000, 400_000, 100)).toBe(1);
    expect(acceptChance(300_000, 400_000, 100)).toBe(0); // ниже порога «наглого» предложения — никогда
  });
  it('в системе: предложение, которое без бонуса часто отвергают, с огромным бонусом принимается всегда', () => {
    const R = 400_000;
    const lot = mkLot({ ...QUIET, reserve: R });
    const wins = (seed: string) => {
      const s = play(started(lot, seed), 500, (n) => n === 1000).s;
      return act(s, { type: 'neg.offer', lotId: baseLot.id, offer: 350_000 }).state.bidding.results[baseLot.id]!.status === 'won';
    };
    const seeds = Array.from({ length: 30 }, (_, i) => `n${i}`);
    expect(seeds.filter(wins).length).toBeLessThan(30);
    give({ stat: 'negotiationChance', mod: 100 });
    expect(seeds.filter(wins).length).toBe(30);
  });
});

describe('salePrice', () => {
  it('потолок дилера растёт на процент эффекта', () => {
    const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
    expect(carById.get(lot.modelId)).toBeDefined();
    const car: Car = {
      id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false },
    };
    const ceiling = () =>
      applyAction({ ...fresh(), garage: [car] }, { type: 'sale.open', carId: car.id, dealerId: dealerById.get('dealer_vadim')!.id }).state.sales.offers[car.id]!.ceiling;
    const base = ceiling();
    give({ stat: 'salePrice', mod: 0.1 });
    expect(ceiling()).toBeGreaterThanOrEqual(Math.round(base * 1.1) - 1000);
    expect(ceiling()).toBeLessThanOrEqual(Math.round(base * 1.1) + 1000);
  });
});
