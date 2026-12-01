import { describe, expect, it } from 'vitest';
import { auctions, balance, carById, countryById, dealers } from '../../data';
import { generateLots } from '../lots/generate';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { dealerCeiling } from './pricing';
import { maxBidFor, priceReference } from './reference';
import { purchaseCost } from '../bidding/cost';
import { addToMarket } from '../market/saturation';
import type { Deal } from './types';

const lots = Array.from({ length: 10 }, (_, d) => generateLots(auctions[0]!, d, 'ref')).flat();
const s1 = createInitialState('ref', 0);
const gm = balance.market.gradeMultiplier;

/** Тот же лот, но честный: истинная оценка = заявленной, без скрытых дефектов (рыночная цена пересчитана под неё). */
const honest = (l: Lot): Lot => ({
  ...l,
  marketPrice: Math.round(l.marketPrice * (gm[l.grade]! / gm[l.hidden.trueGrade]!)),
  hidden: { ...l.hidden, trueGrade: l.grade, hiddenDefects: [] },
});

describe('справочник цен', () => {
  it('на ранге 1 — только открытые страны (Россия), с фрахтом; вилка low ≤ high', () => {
    for (const lot of lots.slice(0, 20)) {
      const ref = priceReference(s1, lot);
      expect(ref.map((r) => r.countryId)).toEqual(['russia']);
      expect(ref[0]!.low).toBeLessThanOrEqual(ref[0]!.high);
      expect(ref[0]!.low % 1000).toBe(0);
      expect(ref[0]!.freight).toBeGreaterThan(0);
      expect(ref[0]!.sold).toBeNull();
    }
  });

  it('не раскрывает скрытое: машина с подвохом и её честный двойник дают одну и ту же вилку', () => {
    const tricky = lots.filter((l) => l.hidden.trueGrade !== l.grade || l.hidden.hiddenDefects.length > 0);
    expect(tricky.length).toBeGreaterThan(5);
    for (const lot of tricky) {
      const [a] = priceReference(s1, lot);
      const [b] = priceReference(s1, honest(lot));
      expect(Math.abs(a!.low - b!.low), lot.id).toBeLessThanOrEqual(1000); // only rounding to thousands may differ
      expect(Math.abs(a!.high - b!.high), lot.id).toBeLessThanOrEqual(1000);
    }
  });

  it('предел дилера по машине «как в листе» всегда внутри вилки', () => {
    const russia = countryById.get('russia')!;
    const vadim = dealers.find((d) => d.countryId === 'russia')!;
    for (const lot of lots.slice(0, 40)) {
      const [ref] = priceReference(s1, lot);
      for (const noise of [-1, -0.3, 0, 0.5, 1]) {
        const c = dealerCeiling(honest(lot), carById.get(lot.modelId)!, russia, vadim, false, noise);
        expect(c, lot.id).toBeGreaterThanOrEqual(ref!.low - 1);
        expect(c, lot.id).toBeLessThanOrEqual(ref!.high + 1);
      }
    }
  });

  it('прошлые продажи модели в страну: число и вилка; другие модели не в счёт; с рангом — больше стран', () => {
    const lot = lots[0]!;
    const deal = (modelId: string, salePrice: number): Deal =>
      ({ carId: 'c', modelId, dealerId: 'dealer_vadim', countryId: 'russia', soldAtMs: 0, salePrice, currency: 'RUB', local: 1, rate: 1, fxEffect: 0, cost: 0, freight: 0, profit: 0 });
    const s: GameState = { ...s1, sales: { ...s1.sales, journal: [deal(lot.modelId, 900_000), deal(lot.modelId, 1_100_000), deal('other_model', 5)] } };
    expect(priceReference(s, lot)[0]!.sold).toEqual({ count: 2, low: 900_000, high: 1_100_000 });
    const rich: GameState = { ...s1, rank: 6, office: { ...s1.office, level: 3 }, staff: { ...s1.staff, hired: [{ id: 'l', roleId: 'lawyer', traits: [], level: 1 } as never] } };
    const many = priceReference(rich, lot);
    expect(many.length).toBeGreaterThan(1);
    for (let i = 1; i < many.length; i++) expect(many[i - 1]!.high).toBeGreaterThanOrEqual(many[i]!.high);
  });
});

describe('аналитик: до какой ставки лот окупается', () => {
  const costs = { flat: 10_000, rate: 0.03, recycle: 15_000, commission: 0.05 };

  it('maxBidFor — наибольшая ставка (шаг 1000), при которой покупка со сборами + фрахт ≤ выручки', () => {
    for (const [revenue, freight] of [[1_500_000, 100_000], [800_000, 120_000], [3_000_000, 90_000]] as const) {
      const p = maxBidFor(revenue, freight, costs);
      expect(p % 1000).toBe(0);
      expect(purchaseCost(p, costs) + freight).toBeLessThanOrEqual(revenue);
      expect(purchaseCost(p + 1000, costs) + freight).toBeGreaterThan(revenue);
    }
    expect(maxBidFor(100_000, 120_000, costs)).toBe(0); // freight alone eats it
  });

  it('без аналитика — не считается; с аналитиком — safe ≤ best и не больше вилки', () => {
    const lot = lots[0]!;
    expect(priceReference(s1, lot)[0]!.breakEven).toBeNull();
    const withAnalyst: GameState = { ...s1, rank: 2, staff: { ...s1.staff, hired: [{ id: 'a', roleId: 'analyst', traits: [], level: 1 } as never] } };
    for (const l of lots.slice(0, 20)) {
      const [r] = priceReference(withAnalyst, l);
      expect(r!.breakEven, l.id).not.toBeNull();
      expect(r!.breakEven!.safe).toBeLessThanOrEqual(r!.breakEven!.best);
      expect(r!.breakEven!.best).toBeLessThan(r!.high);
    }
  });
});

describe('справочник и насыщение', () => {
  it('завоз модели сдвигает вилку вниз ровно на множитель насыщения и показывает его', () => {
    const lot = lots[0]!;
    const [clean] = priceReference(s1, lot);
    let s = s1;
    for (let i = 0; i < 5; i++) s = addToMarket(s, 'russia', lot.modelId);
    const [sat] = priceReference(s, lot);
    expect(clean!.market).toBe(1);
    expect(sat!.market).toBeCloseTo(1 - 5 * balance.market.saturation.step);
    expect(sat!.high).toBeLessThan(clean!.high);
    expect(Math.abs(sat!.high - clean!.high * sat!.market)).toBeLessThanOrEqual(2000);
  });
});
