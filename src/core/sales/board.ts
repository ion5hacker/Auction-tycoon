import { balance, cars, countryById, dealers } from '../../data';
import type { Dealer } from '../../schemas/dealers';
import { dayOf } from '../clock';
import { trustLevel } from '../dealers/trust';
import { statMod } from '../effects';
import { marketPrice, normalMileagePerYear } from '../lots/pricing';
import type { Lot } from '../lots/types';
import { countryAccepts } from '../market/age';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { GameState } from '../state';
import { localValue } from './pricing';
import { saturationFactor } from '../market/saturation';

/** Объявление дилера «куплю» на один игровой день. Без обязательств: это подсказка, что ему сейчас нужно и почём. */
export interface Want {
  dealerId: string;
  modelId: string;
  /** Не хуже этой оценки. */
  minGrade: string;
  /** Не старше этого года выпуска. */
  minYear: number;
  /** До скольки дилер готов дойти за типичную такую машину, иены (вниз до тысяч), с надбавкой за объявление. */
  price: number;
}

const cfg = () => balance.board;

/** Типичная машина объявления: середина любимого страной возраста, обычный пробег, заявленная оценка = истинной. */
function typicalLot(modelId: string, year: number, grade: string): Lot {
  const model = cars.find((m) => m.id === modelId)!;
  const mileageKm = Math.round(normalMileagePerYear(balance) * Math.max(0, balance.market.referenceYear - year));
  const interiorGrade = cfg().interiorGrade;
  const price = marketPrice({ model, year, mileageKm, grade, interiorGrade }, balance);
  return {
    id: 'board', hallId: '', day: 0, number: 0, modelId, year, mileageKm, grade, interiorGrade, defects: [], seconds: 0,
    startPrice: 0, reserve: null, marketPrice: price, hidden: { trueGrade: grade, hiddenDefects: [], fraud: null }, remarks: [],
  };
}

function wantOf(state: GameState, dealer: Dealer, day: number): Want | null {
  const country = countryById.get(dealer.countryId);
  if (!country || !meetsRequires(state, country.requires)) return null;
  // Свой поток ГСЧ на (сид, день, дилер): открытие новой страны не меняет объявления остальных.
  const rng = Rng.from(`${state.seed}:board:${day}:${dealer.id}`);
  const models = cars.filter((m) => (m.demand[country.id] ?? 0) > 0 && country.wantedClasses.includes(m.class));
  if (models.length === 0) return null;
  // Чем выше спрос на модель в стране, тем чаще дилер её ищет.
  const total = models.reduce((s, m) => s + m.demand[country.id]!, 0);
  let roll = rng.float() * total;
  const model = models.find((m) => (roll -= m.demand[country.id]!) < 0) ?? models[models.length - 1]!;
  const grades = cfg().grades;
  const minGrade = grades[Math.floor(rng.float() * grades.length)]!;
  const { min, max } = country.preferredAgeYears;
  let age = min + Math.floor(rng.float() * (max - min + 1));
  if (country.minAgeYears !== undefined) age = Math.max(age, country.minAgeYears);
  const minYear = balance.market.referenceYear - age;
  if (!countryAccepts(country, minYear)) return null;
  const value = localValue(typicalLot(model.id, minYear, minGrade), model, country, minGrade) * statMod(state, 'salePrice', { country: country.id, dealer: dealer.id, fitsNotice: true, model: model.id, carClass: model.class }) * saturationFactor(state, country.id, model.id);
  const cap = Math.round(dealer.budget * trustLevel(state, dealer.id).budgetMult);
  const price = Math.floor(Math.min(cap, value) / 1000) * 1000;
  return price > 0 ? { dealerId: dealer.id, modelId: model.id, minGrade, minYear, price } : null;
}

/**
 * Доска объявлений на игровой день: по одному «куплю» от каждого дилера открытых стран. Чистая функция от (сид, день, состояние):
 * в сейве не хранится и от частоты тиков не зависит. Цена — по той же формуле, что справочник цен и потолок дилера.
 */
export function dealerBoard(state: GameState, day = dayOf(state.clock.gameMs, balance.dayLengthMinutes * 60_000)): Want[] {
  return dealers.map((d) => wantOf(state, d, day)).filter((w): w is Want => w !== null);
}

/** Лот подходит под объявление: та же модель, оценка по листу не хуже, год не старше. */
export function lotMatches(lot: Pick<Lot, 'modelId' | 'grade' | 'year'>, w: Want): boolean {
  const order = balance.lots.gradeOrder;
  return lot.modelId === w.modelId && order.indexOf(lot.grade) <= order.indexOf(w.minGrade) && lot.year >= w.minYear;
}
