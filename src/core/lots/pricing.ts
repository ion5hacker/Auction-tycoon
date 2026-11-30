import type { Balance } from '../../schemas/balance';
import type { CarModel } from '../../schemas/cars';

export interface PriceInput {
  model: CarModel;
  year: number;
  mileageKm: number;
  grade: string;
  interiorGrade: string;
}

/** Нормальный годовой пробег — середина диапазона генератора. */
export function normalMileagePerYear(b: Balance): number {
  return (b.lots.mileagePerYear.min + b.lots.mileagePerYear.max) / 2;
}

/** Рыночная цена в йенах (целое): база × возраст × пробег × оценка × салон. */
export function marketPrice(input: PriceInput, b: Balance): number {
  const { model, year, mileageKm, grade, interiorGrade } = input;
  const age = Math.max(0, b.market.referenceYear - year);
  const ageFactor = model.legend
    ? Math.min(b.market.legend.cap, 1 + b.market.legend.growthPerYear * age)
    : Math.max(b.market.depreciationFloor, Math.pow(1 - b.market.depreciationPerYear, age));
  const excess10k = (mileageKm - normalMileagePerYear(b) * age) / 10_000;
  const mileageFactor = Math.min(1.2, Math.max(0.5, 1 - b.market.mileagePer10k * excess10k));
  const gradeFactor = b.market.gradeMultiplier[grade];
  const interiorFactor = b.market.interiorMultiplier[interiorGrade];
  if (gradeFactor === undefined) throw new Error(`unknown grade: ${grade}`);
  if (interiorFactor === undefined) throw new Error(`unknown interior grade: ${interiorGrade}`);
  return Math.round(model.basePrice * ageFactor * mileageFactor * gradeFactor * interiorFactor);
}
