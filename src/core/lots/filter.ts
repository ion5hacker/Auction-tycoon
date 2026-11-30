import { balance as defaultBalance, cars as defaultCars } from '../../data';
import type { Balance } from '../../schemas/balance';
import type { CarModel } from '../../schemas/cars';
import type { Lot } from './types';

export interface LotFilter {
  makerId: string | null;
  /** Не хуже этой оценки. */
  minGrade: string | null;
  minYear: number | null;
  /** Стартовая цена не выше (резерв игроку неизвестен). */
  maxPrice: number | null;
}

export const NO_FILTER: LotFilter = { makerId: null, minGrade: null, minYear: null, maxPrice: null };

export function filterLots(
  lots: readonly Lot[],
  f: LotFilter,
  cars: readonly CarModel[] = defaultCars,
  balance: Balance = defaultBalance,
): Lot[] {
  const makerOf = new Map(cars.map((c) => [c.id, c.makerId]));
  const order = balance.lots.gradeOrder;
  const minIdx = f.minGrade === null ? Infinity : order.indexOf(f.minGrade);
  return lots.filter(
    (l) =>
      (f.makerId === null || makerOf.get(l.modelId) === f.makerId) &&
      (f.minGrade === null || order.indexOf(l.grade) <= minIdx) &&
      (f.minYear === null || l.year >= f.minYear) &&
      (f.maxPrice === null || l.startPrice <= f.maxPrice),
  );
}
