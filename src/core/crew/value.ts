import { balance, carById, carrierById, countries, dealers } from '../../data';
import { statMod } from '../effects';
import { carrierFull, routeOptions, shippingQuote, type Quote, type Route } from '../logistics/quote';
import type { Lot } from '../lots/types';
import { countryAccepts } from '../market/age';
import { saturationAhead } from '../market/saturation';
import { meetsRequires } from '../requires';
import { likedFactor, localValue } from '../sales/pricing';
import { trustLevel } from '../dealers/trust';
import type { Dealer } from '../../schemas/dealers';
import { dealerVanished } from '../worldEvents/info';
import { contractDestination } from '../contracts/info';
import type { GameState } from '../state';

/** Самый дешёвый маршрут, которым можно ехать сейчас: свои суда без места пропускаются. */
export function cheapestFreeRoute(state: GameState, hallId: string, countryId: string): { route: Route; quote: Quote } | null {
  let best: { route: Route; quote: Quote } | null = null;
  for (const o of routeOptions(countryId, state)) {
    if (carrierFull(state, o.carrierId)) continue;
    const route = { hallId, countryId, ...o };
    const quote = shippingQuote(state, route);
    if (quote && (!best || quote.total < best.quote.total || (quote.total === best.quote.total && quote.travelMs < best.quote.travelMs))) best = { route, quote };
  }
  return best;
}

/**
 * Лучший дилер страны для машины (или вообще, без машины): тот, кто на месте и даст больше — бюджет с поправкой на доверие
 * и любимый класс; при равенстве — менее придирчивый (реже найдёт скрытое).
 */
export function bestDealer(state: GameState, countryId: string, modelId?: string) {
  const model = modelId ? carById.get(modelId) : undefined;
  const score = (d: Dealer) => d.budget * trustLevel(state, d.id).budgetMult * (model ? likedFactor(d, model) : 1);
  return dealers.filter((d) => d.countryId === countryId && !dealerVanished(state, d.id)).sort((a, b) => score(b) - score(a) || a.nitpick - b.nitpick)[0] ?? null;
}

export interface Destination {
  countryId: string;
  route: Route;
  quote: Quote;
  /** Ожидаемая выручка, иены: оценка дилера по листу × насыщение × `crew.resaleShare`, не выше бюджета дилера. */
  value: number;
}

/** Лучшая страна для машины: максимум (выручка − доставка) среди открытых и принимающих машину такого возраста. */
export function bestDestination(state: GameState, lot: Lot): Destination | null {
  const model = carById.get(lot.modelId);
  if (!model) return null;
  let best: Destination | null = null;
  for (const country of countries) {
    if (!meetsRequires(state, country.requires) || !countryAccepts(country, lot.year)) continue;
    const r = cheapestFreeRoute(state, lot.hallId, country.id);
    const dealer = bestDealer(state, country.id, lot.modelId);
    if (!r || !dealer) continue;
    const value = Math.min(localValue(lot, model, country, lot.grade) * saturationAhead(state, country.id, model.id) * balance.crew.resaleShare, dealer.budget);
    if (value <= 0) continue;
    if (!best || value - r.quote.total > best.value - best.quote.total) best = { countryId: country.id, route: r.route, quote: r.quote, value };
  }
  // Принятый крупный контракт берёт лот дороже рынка: штат везёт и покупает под него, пока партия не набрана.
  const k = contractDestination(state, lot);
  const kr = k && cheapestFreeRoute(state, lot.hallId, k.countryId);
  if (k && kr) {
    const value = k.value * balance.crew.resaleShare;
    if (!best || value - kr.quote.total > best.value - best.quote.total) best = { countryId: k.countryId, route: kr.route, quote: kr.quote, value };
  }
  return best;
}

/** Страховать ли груз: ожидаемая доля потери (риск перевозчика × эффекты × средний размер повреждения) больше ставки премии. */
export function worthInsuring(state: GameState, carrierId: string): boolean {
  const carrier = carrierById.get(carrierId);
  if (!carrier) return false;
  const { minShare, maxShare } = balance.logistics.damage;
  return Math.min(1, carrier.damageRisk * statMod(state, 'damageRisk')) * ((minShare + maxShare) / 2) > balance.insurance.rate;
}
