import { balance } from '../../data';
import { dayOf } from '../clock';
import type { GameState } from '../state';

const cfg = () => balance.market.saturation;
const today = (s: GameState): number => dayOf(s.clock.gameMs, balance.dayLengthMinutes * 60_000);
const key = (countryId: string, modelId: string): string => `${countryId}:${modelId}`;

/** Сколько машин модели «висит» на рынке страны сейчас: записанный запас, растаявший за прошедшие дни. */
export function marketStock(state: GameState, countryId: string, modelId: string): number {
  const e = state.market.stock[key(countryId, modelId)];
  if (!e) return 0;
  return e.v * Math.pow(1 - cfg().decayPerDay, Math.max(0, today(state) - e.day));
}

/** Множитель цены от насыщения: 1 − шаг × запас, но не ниже пола. Общий для дилера, справочника и доски. */
export function saturationFactor(state: GameState, countryId: string, modelId: string): number {
  return Math.max(cfg().floor, 1 - cfg().step * marketStock(state, countryId, modelId));
}

/** Свои машины этой модели, ещё не проданные: купленные, на складе, в пути (в эту страну или пока без страны). */
export function pendingOfModel(state: GameState, countryId: string, modelId: string): number {
  const cars = state.garage.filter((c) => c.lot.modelId === modelId && (!c.shipment || c.shipment.countryId === countryId)).length;
  return cars + state.purchases.filter((p) => p.lot.modelId === modelId).length;
}

/** Насыщение, каким оно будет, когда продашь и то, что уже везёшь: для оценки «стоит ли брать ещё одну такую». */
export function saturationAhead(state: GameState, countryId: string, modelId: string): number {
  return Math.max(cfg().floor, 1 - cfg().step * (marketStock(state, countryId, modelId) + pendingOfModel(state, countryId, modelId)));
}

/** Продажа модели в страну: запас растёт на машину (сначала тает до сегодняшнего дня). Почти растаявшие записи удаляются. */
export function addToMarket(state: GameState, countryId: string, modelId: string): GameState {
  const day = today(state);
  const stock: GameState['market']['stock'] = {};
  for (const [k, e] of Object.entries(state.market.stock)) {
    const v = e.v * Math.pow(1 - cfg().decayPerDay, Math.max(0, day - e.day));
    if (v >= 0.05) stock[k] = { v, day };
  }
  const k = key(countryId, modelId);
  stock[k] = { v: (stock[k]?.v ?? 0) + 1, day };
  return { ...state, market: { stock } };
}

/** Самое сильное насыщение среди открытых записей (для сцены Гэна): наименьший множитель. */
export function worstSaturation(state: GameState): number {
  let worst = 1;
  for (const k of Object.keys(state.market.stock)) {
    const [c, m] = k.split(':') as [string, string];
    worst = Math.min(worst, saturationFactor(state, c, m));
  }
  return worst;
}
