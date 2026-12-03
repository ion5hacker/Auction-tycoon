import { routeOptions, shippingQuote, carrierFull, type Quote, type Route } from '../core/logistics/quote';
import type { GameState } from '../core/state';
import type { Car } from '../core/logistics/types';
import type { GameAction } from '../core/game';
import { containersOpen, containerSlots, fullContainerCost } from '../core/containers/info';
import { waitingCars } from '../core/crew/containers';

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

/**
 * Контейнеры умного бота: машины в одну страну кладутся в контейнер, только если их хватает на полный сразу и за машину
 * в нём дешевле ро-ро; остальные едут ро-ро. Ждать набора боту невыгодно: экономия фрахта (≈ 40% от ¥120k) — меньше
 * дня простоя денег в машине (B3: «собирать как логист» стоило активному боту до половины капитала).
 */
export function shipFullContainers(s0: GameState, dest: (s: GameState, car: Car) => { countryId: string; total: number } | null, apply: (s: GameState, a: GameAction) => GameState): GameState {
  if (!containersOpen(s0)) return s0;
  let s = s0;
  const slots = containerSlots(s);
  const groups = new Map<string, { car: Car; total: number }[]>();
  for (const car of waitingCars(s)) {
    const d = dest(s, car);
    if (d) groups.set(d.countryId, [...(groups.get(d.countryId) ?? []), { car, total: d.total }]);
  }
  for (const [countryId, cars] of groups) {
    if (cars.length < slots) continue;
    const routes = routeOptions(countryId, s).map((o) => ({ countryId, ...o }));
    // Маршрут, где полный контейнер дешевле ро-ро для всех машин группы, — самый дешёвый по сумме.
    const priced = routes.flatMap((r) => {
      const costs = cars.map((c) => fullContainerCost(s, c.car, r));
      return costs.every((x, i) => x !== null && x < cars[i]!.total) ? [{ r, sum: costs.reduce((a: number, x) => a + x!, 0) }] : [];
    });
    const best = priced.sort((a, b) => a.sum - b.sum)[0];
    if (!best) continue;
    for (const { car } of cars.slice(0, Math.floor(cars.length / slots) * slots)) s = apply(s, { type: 'container.load', carId: car.id, ...best.r });
  }
  return s;
}
