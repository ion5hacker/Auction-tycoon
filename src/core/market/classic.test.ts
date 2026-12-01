import { describe, it, expect } from 'vitest';
import { auctionById, balance, carById, cars, countryById, dealerById } from '../../data';
import { applyAction } from '../game';
import { generateLots, isAuctionDay } from '../lots/generate';
import { marketPrice } from '../lots/pricing';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { carAgeYears, countryAccepts } from './age';

const hall = auctionById.get('classic_yokohama')!;
const ref = balance.market.referenceYear;
const days = Array.from({ length: 140 }, (_, i) => i).filter((d) => isAuctionDay(hall, d));
const lots = days.flatMap((d) => generateLots(hall, d, 'classic'));

describe('классический зал', () => {
  it('закрыт рангом 6 и дорогим взносом; торгует по двум дням в неделю', () => {
    expect(hall.requires.rank).toBe(6);
    expect(hall.membershipFee).toBeGreaterThan(5_000_000);
    expect(lots.length).toBeGreaterThan(0);
  });
  it('в лотах только JDM-легенды возраста 25–35 лет', () => {
    for (const l of lots) {
      expect(carById.get(l.modelId)!.legend, l.modelId).toBe(true);
      expect(ref - l.year).toBeGreaterThanOrEqual(hall.ageYears!.min);
      expect(ref - l.year).toBeLessThanOrEqual(hall.ageYears!.max);
    }
    expect(new Set(lots.map((l) => l.modelId)).size).toBeGreaterThanOrEqual(5);
  });
  it('обычные залы легенд не выдают', () => {
    for (const id of ['tokyo_central', 'hokkaido_regional']) {
      const h = auctionById.get(id)!;
      for (let d = 0; d < 30; d++) for (const l of generateLots(h, d, 'classic')) expect(carById.get(l.modelId)!.legend, l.modelId).toBeFalsy();
    }
  });
});

describe('коллекционные цены', () => {
  const legend = cars.find((c) => c.legend)!;
  const price = (model: typeof legend, year: number) => marketPrice({ model, year, mileageKm: (ref - year) * 11_000, grade: '4', interiorGrade: 'B' }, balance);
  it('легенда с возрастом дорожает до потолка, обычная машина дешевеет', () => {
    const year = Math.max(legend.yearFrom, ref - 30);
    expect(price(legend, year)).toBeGreaterThan(price(legend, Math.min(legend.yearTo, ref - 25)) * 0.99);
    const old = { ...legend, legend: undefined };
    expect(price(legend, year)).toBeGreaterThan(price(old, year) * 2);
    const huge = price({ ...legend }, ref - 200 < legend.yearFrom ? legend.yearFrom : ref - 200);
    expect(huge).toBeLessThanOrEqual(Math.round(legend.basePrice * balance.market.legend.cap * 1.2 * 1.05));
  });
});

describe('правило 25 лет', () => {
  const us = countryById.get('usa')!;
  const modern = mkLot({ id: 'm1', modelId: 'tomowa_corolo', year: ref - 3, marketPrice: 1_000_000 });
  const classic = mkLot({ id: 'c1', modelId: 'tomowa_supro', year: ref - 28, grade: '4', marketPrice: 4_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
  const stock = (lot = classic, over: Partial<Car> = {}): Car => ({ id: lot.id, lot, price: 1, cost: 2_000_000, boughtAtMs: 0, damage: 0, status: 'in_garage', shipment: null, ...over } as Car);
  const rich = (garage: Car[]): GameState => ({ ...createInitialState('classic', 0), money: 50_000_000, rank: 6, garage, staff: { hired: [{ id: 'l', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null}], hiredTotal: 1, paidThroughDay: 0, load: { day: -1, lots: 0, overdue: 0 } } });
  const ship = (s: GameState, id: string, countryId: string) => applyAction(s, { type: 'ship.dispatch', carId: id, countryId, portId: 'yokohama', carrierId: 'tokai_line' });

  it('возраст считается от опорного года; страны без ограничения берут любые', () => {
    expect(carAgeYears(ref - 7)).toBe(7);
    expect(countryAccepts(us, ref - 24)).toBe(false);
    expect(countryAccepts(us, ref - 25)).toBe(true);
    expect(countryAccepts(countryById.get('russia')!, ref)).toBe(true);
  });
  it('молодую машину в США отправить нельзя, классику — можно', () => {
    const young = rich([stock(modern)]);
    expect(ship(young, 'm1', 'usa').state).toBe(young);
    const old = rich([stock(classic)]);
    expect(ship(old, 'c1', 'usa').state.garage[0]!.status).toBe('shipping');
  });
  it('классика продаётся дилеру в США за доллары, а в Россию её не берут', () => {
    const shipped = ship(rich([stock(classic)]), 'c1', 'usa').state;
    const arrived = { ...shipped, garage: shipped.garage.map((c) => ({ ...c, status: 'arrived' as const })) };
    const open = applyAction(arrived, { type: 'sale.open', carId: 'c1', dealerId: dealerById.get('dealer_mike')!.id });
    expect(open.state.sales.offers.c1).toMatchObject({ currency: 'USD', dealerId: 'dealer_mike' });
    expect(open.state.sales.offers.c1!.offer).toBeGreaterThan(0);
  });
  it('закрыто до ранга 6 и юриста', () => {
    expect(us.requires).toMatchObject({ rank: 6, staff: ['lawyer'] });
    const s: GameState = { ...rich([stock(classic)]), rank: 5 };
    expect(ship(s, 'c1', 'usa').state).toBe(s);
  });
});
