import { balance } from '../../data';
import type { Country } from '../../schemas/countries';

/** Возраст машины по году выпуска лота. */
export const carAgeYears = (year: number): number => Math.max(0, balance.market.referenceYear - year);

/** Берёт ли страна машину такого года: США и Великобритания — только 25+ (правило 25 лет). */
export const countryAccepts = (country: Pick<Country, 'minAgeYears' | 'maxAgeYears'>, year: number): boolean =>
  (country.minAgeYears === undefined || carAgeYears(year) >= country.minAgeYears) &&
  (country.maxAgeYears === undefined || carAgeYears(year) <= country.maxAgeYears);
