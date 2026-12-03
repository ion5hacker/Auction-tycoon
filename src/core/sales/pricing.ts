import { balance as defaultBalance } from '../../data';
import type { Balance } from '../../schemas/balance';
import type { CarModel } from '../../schemas/cars';
import type { Country } from '../../schemas/countries';
import type { Dealer } from '../../schemas/dealers';
import type { Lot } from '../lots/types';

/**
 * Цена, которую дилер заплатит за машину, если она именно такая, какой её видно по листу:
 * рынок Японии × спрос × возраст × класс × наценка экспорта, за вычетом пошлины.
 * `grade`: оценка, по которой считаем (заявленная или истинная).
 */
export function localValue(
  lot: Lot,
  model: CarModel,
  country: Country,
  grade: string,
  b: Balance = defaultBalance,
): number {
  const gm = b.market.gradeMultiplier;
  const base = lot.marketPrice * (gm[grade]! / gm[lot.hidden.trueGrade]!);
  const demand = model.demand[country.id] ?? 0;
  const age = Math.max(0, b.market.referenceYear - lot.year);
  const { min, max } = country.preferredAgeYears;
  const off = age < min ? min - age : age > max ? age - max : 0;
  const ageFactor = Math.max(b.sales.ageFloor, 1 - off * b.sales.agePenaltyPerYear);
  const classFactor = country.wantedClasses.includes(model.class) ? 1 : b.sales.wrongClassFactor;
  const gross = base * demand * ageFactor * classFactor * b.sales.exportPremium;
  return Math.round(gross / (1 + country.dutyRate));
}

/** Есть ли у машины скрытое состояние, которое лист не показывает. */
export const hasHiddenIssues = (lot: Lot): boolean =>
  lot.hidden.trueGrade !== lot.grade || lot.hidden.hiddenDefects.length > 0 || lot.hidden.fraud !== null;

/** Потеря цены от подвоха, если его вскрыли (доля); нет подвоха — 0. */
export const fraudLoss = (lot: Lot, b: Balance = defaultBalance): number => (lot.hidden.fraud ? b.fraud.types[lot.hidden.fraud].loss : 0);

/** Любимый класс дилера — надбавка `sales.likedBonus`, иначе 1. */
export const likedFactor = (dealer: Pick<Dealer, 'likes'>, model: Pick<CarModel, 'class'>, b: Balance = defaultBalance): number =>
  dealer.likes?.includes(model.class) ? 1 + b.sales.likedBonus : 1;

/** Потолок дилера: цена с учётом того, нашёл ли он скрытое; шум рынка, любимый класс и бюджет дилера. */
export function dealerCeiling(
  lot: Lot,
  model: CarModel,
  country: Country,
  dealer: Dealer,
  found: boolean,
  noise: number,
  b: Balance = defaultBalance,
): number {
  const grade = found ? lot.hidden.trueGrade : lot.grade;
  // Вскрыл — платит по истинной оценке и за вычетом подвоха (скрученный пробег, утопленник…).
  const value = localValue(lot, model, country, grade, b) * (1 + noise * b.market.priceNoise) * (found ? 1 - fraudLoss(lot, b) : 1) * likedFactor(dealer, model, b);
  return Math.min(dealer.budget, Math.round(value));
}
