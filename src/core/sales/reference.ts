import { balance, carById, countries, dealers } from '../../data';
import { statMod } from '../effects';
import { cheapestRoute } from '../logistics/quote';
import type { Lot } from '../lots/types';
import { countryAccepts } from '../market/age';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { trustLevel } from '../dealers/trust';
import { localValue } from './pricing';

const ROUND = 1000;

/** Справочник цен по одной стране: что известно игроку до покупки. */
export interface CountryReference {
  countryId: string;
  /** Предел, до которого дилеры страны могут дойти в торге за машину «как в листе», иены: вилка из-за колебаний рынка. */
  low: number;
  high: number;
  /** Фрахт самым дешёвым маршрутом из зала лота; null — маршрута нет. */
  freight: number | null;
  /** Прошлые продажи этой модели в страну (из журнала сделок); null — ещё не продавали. */
  sold: { count: number; low: number; high: number } | null;
}

/**
 * Справочник цен для листа лота. Только то, что видно по листу: цена считается по **заявленной** оценке
 * (скрытые дефекты и истинная оценка не участвуют), как у бота симуляции. Страны — открытые, принимающие машину этого года,
 * со спросом на модель и хотя бы одним дилером; по убыванию верхней границы. Потолок — бюджет самого богатого дилера с учётом доверия.
 */
export function priceReference(state: GameState, lot: Lot): CountryReference[] {
  const model = carById.get(lot.modelId);
  if (!model) return [];
  const noise = balance.market.priceNoise;
  const out: CountryReference[] = [];
  for (const country of countries) {
    if (!meetsRequires(state, country.requires) || !countryAccepts(country, lot.year) || (model.demand[country.id] ?? 0) <= 0) continue;
    const local = dealers.filter((d) => d.countryId === country.id);
    if (local.length === 0) continue;
    const cap = Math.max(...local.map((d) => Math.round(d.budget * trustLevel(state, d.id).budgetMult)));
    const value = localValue(lot, model, country, lot.grade) * statMod(state, 'salePrice', { country: country.id });
    const deals = state.sales.journal.filter((d) => d.modelId === lot.modelId && d.countryId === country.id);
    out.push({
      countryId: country.id,
      // Rounded outwards to whole thousands: an estimate, not false precision; the dealer's ceiling stays inside.
      low: Math.min(cap, Math.floor((value * (1 - noise)) / ROUND) * ROUND),
      high: Math.min(cap, Math.ceil((value * (1 + noise)) / ROUND) * ROUND),
      freight: cheapestRoute(state, lot.hallId, country.id)?.quote.total ?? null,
      sold: deals.length ? { count: deals.length, low: Math.min(...deals.map((d) => d.salePrice)), high: Math.max(...deals.map((d) => d.salePrice)) } : null,
    });
  }
  return out.sort((a, b) => b.high - a.high);
}
