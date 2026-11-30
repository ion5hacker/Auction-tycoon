import { auctionById, balance, carrierById, carriers, countryById, portById } from '../../data';
import { statMod } from '../effects';
import type { GameState } from '../state';

/** Маршрут: зал → порт → страна, выбранный перевозчик. */
export interface Route {
  hallId: string;
  countryId: string;
  portId: string;
  carrierId: string;
}

export interface Quote {
  /** Расстояние зал → порт, км. */
  distanceKm: number;
  /** Перегон до порта: база зала + километры × тариф. */
  transfer: number;
  portFee: number;
  /** Фрахт: страна × перевозчик × эффекты (`freight`). */
  freight: number;
  total: number;
  /** Время в пути, мс: страна × перевозчик × эффекты (`shippingTime`). */
  travelMs: number;
  /** Ближайший рейс перевозчика (не раньше «сейчас») и сколько до него ждать. */
  departsAtMs: number;
  waitMs: number;
  /** Когда машина прибудет, если отправить сейчас. */
  arrivesAtMs: number;
}

/** Ближайший слот отправления: каждые `departEveryMinutes` игровых минут от начала игры. */
export function nextDeparture(departEveryMinutes: number, nowMs: number): number {
  const every = departEveryMinutes * 60_000;
  return Math.ceil(nowMs / every) * every;
}

/** Допустимые пары «порт, перевозчик» для страны: порт обслуживает страну, перевозчик ходит из порта. */
export function routeOptions(countryId: string): { portId: string; carrierId: string }[] {
  const country = countryById.get(countryId);
  if (!country) return [];
  return country.ports.flatMap((portId) => carriers.filter((c) => c.ports.includes(portId)).map((c) => ({ portId, carrierId: c.id })));
}

/** Смета маршрута; null — маршрут недопустим (нет зала, порта, перевозчика или пара не обслуживается). */
export function shippingQuote(state: GameState, r: Route): Quote | null {
  const hall = auctionById.get(r.hallId);
  const country = countryById.get(r.countryId);
  const port = portById.get(r.portId);
  const carrier = carrierById.get(r.carrierId);
  if (!hall || !country || !port || !carrier) return null;
  if (!country.ports.includes(port.id) || !carrier.ports.includes(port.id)) return null;
  const distanceKm = Math.round(Math.hypot(hall.pos.x - port.pos.x, hall.pos.y - port.pos.y));
  const transfer = Math.round((hall.transferBase + distanceKm * balance.logistics.transferPerKm) * statMod(state, 'transfer', port.id));
  const freight = Math.round(country.freightFee * carrier.freightMult * statMod(state, 'freight', port.id));
  const travelMs = Math.round(country.baseShippingMinutes * 60_000 * carrier.timeMult * statMod(state, 'shippingTime'));
  const now = state.clock.gameMs;
  const departsAtMs = nextDeparture(carrier.departEveryMinutes, now);
  const portFee = Math.round(port.portFee * statMod(state, 'portFee', port.id));
  return { distanceKm, transfer, portFee, freight, total: transfer + portFee + freight, travelMs, departsAtMs, waitMs: departsAtMs - now, arrivesAtMs: departsAtMs + travelMs };
}

/** Самый дешёвый допустимый маршрут (при равенстве — быстрее). null — в страну возить нельзя. */
export function cheapestRoute(state: GameState, hallId: string, countryId: string): { route: Route; quote: Quote } | null {
  let best: { route: Route; quote: Quote } | null = null;
  for (const o of routeOptions(countryId)) {
    const route = { hallId, countryId, ...o };
    const quote = shippingQuote(state, route);
    if (quote && (!best || quote.total < best.quote.total || (quote.total === best.quote.total && quote.travelMs < best.quote.travelMs))) best = { route, quote };
  }
  return best;
}
