import { describe, it, expect } from 'vitest';
import { auctions, balance, carById } from '../../data';
import { filterLots, NO_FILTER } from './filter';
import { daysUntilAuction, generateLots } from './generate';

const hall = auctions[0]!;
const lots = [0, 1, 2, 3, 4].flatMap((d) => generateLots(hall, d, 'filter-seed'));

describe('filterLots', () => {
  it('без фильтра — все лоты', () => expect(filterLots(lots, NO_FILTER)).toHaveLength(lots.length));

  it('по марке', () => {
    const r = filterLots(lots, { ...NO_FILTER, makerId: 'nisun' });
    expect(r.length).toBeGreaterThan(0);
    expect(r.length).toBeLessThan(lots.length);
    for (const l of r) expect(carById.get(l.modelId)!.makerId).toBe('nisun');
  });

  it('по минимальной оценке («не хуже»)', () => {
    const order = balance.lots.gradeOrder;
    const r = filterLots(lots, { ...NO_FILTER, minGrade: '4' });
    expect(r.length).toBeGreaterThan(0);
    for (const l of r) expect(order.indexOf(l.grade)).toBeLessThanOrEqual(order.indexOf('4'));
    expect(r.some((l) => l.grade === '4.5' || l.grade === '5')).toBe(true);
  });

  it('по году и по цене', () => {
    for (const l of filterLots(lots, { ...NO_FILTER, minYear: 2020 })) expect(l.year).toBeGreaterThanOrEqual(2020);
    for (const l of filterLots(lots, { ...NO_FILTER, maxPrice: 500_000 })) expect(l.startPrice).toBeLessThanOrEqual(500_000);
  });

  it('фильтры складываются (И)', () => {
    const f = { makerId: 'tomowa', minGrade: '3.5', minYear: 2018, maxPrice: 1_000_000 };
    const r = filterLots(lots, f);
    expect(r.length).toBeLessThanOrEqual(filterLots(lots, { ...NO_FILTER, makerId: 'tomowa' }).length);
    for (const l of r) expect(carById.get(l.modelId)!.makerId).toBe('tomowa');
  });

  it('не мутирует вход', () => {
    const copy = structuredClone(lots);
    filterLots(lots, { ...NO_FILTER, makerId: 'hondai' });
    expect(lots).toEqual(copy);
  });
});

describe('daysUntilAuction', () => {
  it.each([[0, 0], [4, 0], [5, 2], [6, 1], [7, 0]])('день %i → через %i', (day, left) => {
    expect(daysUntilAuction(hall, day)).toBe(left);
  });
});
