import { describe, it, expect } from 'vitest';
import { balance, carById } from '../../data';
import { marketPrice, type PriceInput } from './pricing';

const model = carById.get('tomowa_corolo')!;
const base: PriceInput = { model, year: 2021, mileageKm: 40_000, grade: '4', interiorGrade: 'C' };
const price = (o: Partial<PriceInput> = {}) => marketPrice({ ...base, ...o }, balance);

describe('marketPrice', () => {
  it('целое число', () => expect(Number.isInteger(price())).toBe(true));
  it('старше — дешевле', () => expect(price({ year: 2016 })).toBeLessThan(price({ year: 2021 })));
  it('больше пробег — дешевле', () => expect(price({ mileageKm: 120_000 })).toBeLessThan(price({ mileageKm: 40_000 })));
  it('лучше оценка — дороже', () => {
    expect(price({ grade: '5' })).toBeGreaterThan(price({ grade: '4' }));
    expect(price({ grade: '3' })).toBeLessThan(price({ grade: '4' }));
  });
  it('лучше салон — дороже', () => expect(price({ interiorGrade: 'A' })).toBeGreaterThan(price({ interiorGrade: 'E' })));
  it('амортизация не падает ниже пола', () => {
    const floor = model.basePrice * balance.market.depreciationFloor;
    expect(price({ year: 1990, mileageKm: 0, grade: '4', interiorGrade: 'C' })).toBeGreaterThanOrEqual(Math.floor(floor * 0.5));
  });
  it('неизвестная оценка — ошибка', () => expect(() => price({ grade: 'Z' })).toThrow());
});
