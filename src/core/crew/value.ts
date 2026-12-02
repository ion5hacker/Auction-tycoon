import { balance, carById, carrierById, countries, dealers } from '../../data';
import { statMod } from '../effects';
import { carrierFull, routeOptions, shippingQuote, type Quote, type Route } from '../logistics/quote';
import type { Lot } from '../lots/types';
import { countryAccepts } from '../market/age';
import { saturationAhead } from '../market/saturation';
import { meetsRequires } from '../requires';
import { localValue } from '../sales/pricing';
import { dealerVanished } from '../worldEvents/info';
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

/** Самый богатый дилер страны, который на месте (бюджет — потолок цены за одну машину). */
export function richestDealer(state: GameState, countryId: string) {
  return dealers.filter((d) => d.countryId === countryId && !dealerVanished(state, d.id)).sort((a, b) => b.budget - a.budget)[0] ?? null;
}

export interface Destination {
  countryId: string;
  route: Route;
  quote: Quote;
  /** Ожидаемая выручка, иены: оценка дилера по листу × насыщение × `crew.resaleShare`, не выше бюджета дилера. */
  value: number;
}

/**
 * Страны, куда везёт логист: если в штате есть агенты по продажам — только их страны (машину там продадут без игрока);
 * агентов нет — любые открытые.
 */
function agentCountries(state: GameState): Set<string> | null {
  const set = new Set(state.staff.hired.flatMap((e) => (e.task?.kind === 'sell' && !e.trainingUntilMs ? [e.task.countryId] : [])));
  return set.size > 0 ? set : null;
}

/**
 * Лучшая страна для машины: максимум (выручка − доставка) среди открытых и принимающих машину такого возраста
 * (а при агентах в штате — только среди их стран).
 */
export function bestDestination(state: GameState, lot: Lot): Destination | null {
  const model = carById.get(lot.modelId);
  if (!model) return null;
  let best: Destination | null = null;
  const only = agentCountries(state);
  for (const country of countries) {
    if ((only && !only.has(country.id)) || !meetsRequires(state, country.requires) || !countryAccepts(country, lot.year)) continue;
    const r = cheapestFreeRoute(state, lot.hallId, country.id);
    const dealer = richestDealer(state, country.id);
    if (!r || !dealer) continue;
    const value = Math.min(localValue(lot, model, country, lot.grade) * saturationAhead(state, country.id, model.id) * balance.crew.resaleShare, dealer.budget);
    if (value <= 0) continue;
    if (!best || value - r.quote.total > best.value - best.quote.total) best = { countryId: country.id, route: r.route, quote: r.quote, value };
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
