import { routeOptions, shippingQuote, carrierFull, type Quote, type Route } from '../core/logistics/quote';
import type { GameState } from '../core/state';

/** Самый дешёвый маршрут, которым можно ехать сейчас: свои суда без места пропускаются (отправка отклонилась бы). */
export function cheapestFree(s: GameState, hallId: string, countryId: string): { route: Route; quote: Quote } | null {
  let best: { route: Route; quote: Quote } | null = null;
  for (const o of routeOptions(countryId, s)) {
    if (carrierFull(s, o.carrierId)) continue;
    const route = { hallId, countryId, ...o };
    const quote = shippingQuote(s, route);
    if (quote && (!best || quote.total < best.quote.total || (quote.total === best.quote.total && quote.travelMs < best.quote.travelMs))) best = { route, quote };
  }
  return best;
}
