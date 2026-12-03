import { auctionById, balance, carById, countries, dealers } from '../../data';
import { costParamsFor, purchaseCost } from '../bidding/cost';
import { hasStaff } from '../staff/effects';
import type { CostParams } from '../bidding/types';
import { statMod } from '../effects';
import { cheapestRoute } from '../logistics/quote';
import type { Lot } from '../lots/types';
import { countryAccepts } from '../market/age';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { trustLevel } from '../dealers/trust';
import { likedFactor, localValue } from './pricing';
import { roundDown, roundUp } from '../round';
import { saturationFactor } from '../market/saturation';

const ROUND = 1000;

/** Справочник цен по одной стране: что известно игроку до покупки. */
export interface CountryReference {
  countryId: string;
  /** Предел, до которого дилеры страны могут дойти в торге за машину «как в листе», иены: вилка из-за колебаний рынка. */
  low: number;
  high: number;
  /** Множитель насыщения рынка этой модели в стране (1 — не насыщен), уже учтён в вилке. */
  market: number;
  /** Фрахт самым дешёвым маршрутом из зала лота; null — маршрута нет. */
  freight: number | null;
  /** Прошлые продажи этой модели в страну (из журнала сделок); null — ещё не продавали. */
  sold: { count: number; low: number; high: number } | null;
  /**
   * Только с аналитиком: до какой ставки (молотка) лот окупается — со всеми сборами покупки и фрахтом;
   * `safe` — если дилер даст по нижней границе вилки, `best` — по верхней. 0 — не окупится ни при какой ставке.
   */
  breakEven: { safe: number; best: number } | null;
}

/** Наибольшая ставка (вниз до тысяч), при которой стоимость покупки + фрахт не больше выручки; 0 — такой нет. */
export function maxBidFor(revenue: number, freight: number, costs: CostParams): number {
  const budget = revenue - freight;
  let p = roundDown((budget - costs.flat - costs.recycle) / (1 + costs.rate + costs.commission), ROUND);
  while (p > 0 && purchaseCost(p, costs) > budget) p -= ROUND; // округление сборов может стоить шаг
  return Math.max(0, p);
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
  const hall = auctionById.get(lot.hallId);
  const costs = hall && hasStaff(state, 'analyst') ? costParamsFor(hall, state) : null;
  const out: CountryReference[] = [];
  for (const country of countries) {
    if (!meetsRequires(state, country.requires) || !countryAccepts(country, lot.year) || (model.demand[country.id] ?? 0) <= 0) continue;
    const local = dealers.filter((d) => d.countryId === country.id);
    if (local.length === 0) continue;
    const cap = Math.max(...local.map((d) => Math.round(d.budget * trustLevel(state, d.id).budgetMult)));
    const market = saturationFactor(state, country.id, model.id);
    const value = localValue(lot, model, country, lot.grade) * statMod(state, 'salePrice', { country: country.id, model: model.id, carClass: model.class }) * market;
    const deals = state.sales.journal.filter((d) => d.modelId === lot.modelId && d.countryId === country.id);
    // Вилка округлена наружу до тысяч: это оценка, а не ложная точность; потолок дилера остаётся внутри.
    const low = Math.min(cap, roundDown(value * (1 - noise), ROUND));
    // Верх — с надбавкой дилера, который любит этот класс (если такой есть в стране).
    const liked = Math.max(...local.map((d) => likedFactor(d, model)));
    const high = Math.min(cap, roundUp(value * (1 + noise) * liked, ROUND));
    const freight = cheapestRoute(state, lot.hallId, country.id)?.quote.total ?? null;
    out.push({
      countryId: country.id,
      market,
      low,
      high,
      freight,
      breakEven: costs && freight !== null ? { safe: maxBidFor(low, freight, costs), best: maxBidFor(high, freight, costs) } : null,
      sold: deals.length ? { count: deals.length, low: Math.min(...deals.map((d) => d.salePrice)), high: Math.max(...deals.map((d) => d.salePrice)) } : null,
    });
  }
  return out.sort((a, b) => b.high - a.high);
}
