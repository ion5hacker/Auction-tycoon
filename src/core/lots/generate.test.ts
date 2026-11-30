import { describe, it, expect } from 'vitest';
import { auctions, balance, carById, cars } from '../../data';
import { generateLots, isAuctionDay, weekdayOfDay } from './generate';
import type { Lot } from './types';

const hall = auctions[0]!;
const SEED = 'test-world';
const lotsOfDays = (days: number[], seed = SEED) => days.filter((d) => isAuctionDay(hall, d)).flatMap((d) => generateLots(hall, d, seed));

// Много лотов для статистики: 400 дней ≈ 285 торговых дней × 20 лотов.
const many: Lot[] = lotsOfDays(Array.from({ length: 400 }, (_, i) => i));

describe('дни недели', () => {
  it('день 0 — понедельник, цикл 7 дней, отрицательные дни тоже', () => {
    expect([0, 1, 6, 7, -1].map(weekdayOfDay)).toEqual([1, 2, 7, 1, 7]);
  });
  it('в выходной зал не торгует — лотов нет', () => {
    expect(generateLots(hall, 5, SEED)).toEqual([]);
    expect(generateLots(hall, 6, SEED)).toEqual([]);
    expect(generateLots(hall, 0, SEED)).toHaveLength(hall.lotsPerDay);
  });
});

describe('детерминизм', () => {
  it('тот же сид, зал и день — те же лоты', () => {
    expect(generateLots(hall, 2, SEED)).toEqual(generateLots(hall, 2, SEED));
  });
  it('другой день или сид — другие лоты', () => {
    expect(generateLots(hall, 2, SEED)).not.toEqual(generateLots(hall, 3, SEED));
    expect(generateLots(hall, 2, SEED)).not.toEqual(generateLots(hall, 2, 'other'));
  });
  it('результат сериализуется в JSON без потерь', () => {
    const lots = generateLots(hall, 1, SEED);
    expect(JSON.parse(JSON.stringify(lots))).toEqual(lots);
  });
});

describe('форма лотов', () => {
  const lots = generateLots(hall, 0, SEED);
  it('lotsPerDay лотов, номера 1..N, id уникальны', () => {
    expect(lots.map((l) => l.number)).toEqual(Array.from({ length: hall.lotsPerDay }, (_, i) => i + 1));
    expect(new Set(lots.map((l) => l.id)).size).toBe(lots.length);
  });
  it('таймер лота в пределах зала', () => {
    for (const l of many) {
      expect(l.seconds).toBeGreaterThanOrEqual(hall.lotSeconds.min);
      expect(l.seconds).toBeLessThanOrEqual(hall.lotSeconds.max);
    }
  });
});

describe('машины', () => {
  it('модель существует, год в её диапазоне и окне возраста, пробег разумный', () => {
    const ref = balance.market.referenceYear;
    for (const l of many) {
      const m = carById.get(l.modelId)!;
      expect(m, l.id).toBeDefined();
      expect(l.year).toBeGreaterThanOrEqual(m.yearFrom);
      expect(l.year).toBeLessThanOrEqual(Math.min(m.yearTo, ref));
      expect(ref - l.year).toBeLessThanOrEqual(balance.lots.maxAgeYears);
      expect(l.mileageKm).toBeGreaterThan(0);
      expect(l.mileageKm).toBeLessThanOrEqual(balance.lots.mileagePerYear.max * Math.max(ref - l.year, 1) + 100);
    }
  });
  it('редкие модели встречаются реже частых', () => {
    const share = (id: string) => many.filter((l) => l.modelId === id).length / many.length;
    expect(share('tomowa_alfardo')).toBeLessThan(share('tomowa_corolo')); // rarity 4 vs 10
    expect(cars.filter((c) => !c.legend).every((c) => many.some((l) => l.modelId === c.id))).toBe(true); // ни одна не выпала навсегда
  });
});

describe('оценки и дефекты', () => {
  const order = balance.lots.gradeOrder;
  it('оценки из таблицы баланса', () => {
    for (const l of many) {
      expect(order).toContain(l.grade);
      expect(order).toContain(l.hidden.trueGrade);
      expect(Object.keys(balance.lots.interiorWeights)).toContain(l.interiorGrade);
    }
  });
  it('распределение оценок следует весам: 4 чаще S, 4.5 чаще 2', () => {
    const c = (g: string) => many.filter((l) => l.grade === g).length;
    expect(c('4')).toBeGreaterThan(c('S') * 5);
    expect(c('4.5')).toBeGreaterThan(c('2'));
    expect(order.every((g) => c(g) > 0)).toBe(true);
  });
  it('коды дефектов и зоны корректны, число дефектов по оценке', () => {
    for (const l of many) {
      const range = balance.lots.defects.countByGrade[l.grade]!;
      expect(l.defects.length).toBeGreaterThanOrEqual(range.min);
      expect(l.defects.length).toBeLessThanOrEqual(range.max);
      for (const d of [...l.defects, ...l.hidden.hiddenDefects]) {
        expect(d.code).toMatch(/^([AUWC][123]|X)$/);
        expect(balance.lots.defects.zones).toContain(d.zone);
      }
    }
  });
  it('лучшие оценки в среднем с меньшим числом дефектов', () => {
    const avg = (g: string) => {
      const xs = many.filter((l) => l.grade === g);
      return xs.reduce((s, l) => s + l.defects.length, 0) / xs.length;
    };
    expect(avg('5')).toBeLessThan(avg('3'));
    expect(avg('3')).toBeLessThan(avg('R'));
  });
});

describe('скрытое состояние', () => {
  const mismatched = many.filter((l) => l.hidden.trueGrade !== l.grade);
  const order = balance.lots.gradeOrder;
  it('расхождение с оценкой — ровно на один шаг', () => {
    for (const l of mismatched) expect(Math.abs(order.indexOf(l.hidden.trueGrade) - order.indexOf(l.grade))).toBe(1);
  });
  it('скрытые дефекты есть только когда машина хуже оценки', () => {
    for (const l of many) {
      const worse = order.indexOf(l.hidden.trueGrade) > order.indexOf(l.grade);
      if (!worse) expect(l.hidden.hiddenDefects).toEqual([]);
      else expect(l.hidden.hiddenDefects.length).toBeGreaterThanOrEqual(balance.lots.hidden.hiddenDefects.min);
    }
  });
  it('доля расхождений близка к mismatchChance, и «хуже» преобладает', () => {
    const share = mismatched.length / many.length;
    expect(share).toBeGreaterThan(balance.lots.hidden.mismatchChance * 0.8);
    expect(share).toBeLessThanOrEqual(balance.lots.hidden.mismatchChance + 0.02);
    const worse = mismatched.filter((l) => order.indexOf(l.hidden.trueGrade) > order.indexOf(l.grade)).length;
    expect(worse / mismatched.length).toBeGreaterThan(0.6);
  });
});

describe('цены', () => {
  it('стартовая цена и резерв кратны шагу ставки, резерв не ниже старта', () => {
    for (const l of many) {
      expect(l.startPrice % hall.bidStep).toBe(0);
      expect(l.startPrice).toBeGreaterThanOrEqual(hall.bidStep);
      if (l.reserve !== null) {
        expect(l.reserve % hall.bidStep).toBe(0);
        expect(l.reserve).toBeGreaterThanOrEqual(l.startPrice);
      }
    }
  });
  it('стартовая цена ниже рыночной, резерв у ~reserveChance лотов', () => {
    const below = many.filter((l) => l.startPrice < l.marketPrice).length / many.length;
    expect(below).toBeGreaterThan(0.95);
    const withReserve = many.filter((l) => l.reserve !== null).length / many.length;
    expect(Math.abs(withReserve - balance.lots.reserveChance)).toBeLessThan(0.04);
  });
  it('рыночная цена положительна и целая; резерв около рынка', () => {
    for (const l of many) {
      expect(Number.isInteger(l.marketPrice) && l.marketPrice > 0).toBe(true);
      if (l.reserve !== null) {
        expect(l.reserve).toBeGreaterThan(l.marketPrice * 0.75);
        expect(l.reserve).toBeLessThan(l.marketPrice * 1.2);
      }
    }
  });
  it('машины в основном по карману со стартовыми деньгами', () => {
    const affordable = many.filter((l) => l.startPrice < balance.startMoney).length / many.length;
    expect(affordable).toBeGreaterThan(0.9);
  });
});
