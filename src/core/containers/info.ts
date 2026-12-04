import { balance, carrierById, countryById } from '../../data';
import type { Container } from '../../schemas/containers';
import { statMod } from '../effects';
import type { Car } from '../logistics/types';
import { shippingQuote } from '../logistics/quote';
import { countryAccepts } from '../market/age';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { storageDue } from '../storage/info';

const cfg = balance.container;

/** Маршрут контейнера: страна, порт выхода, перевозчик (зал у каждой машины свой — перегон считается по нему). */
export interface ContainerRoute {
  countryId: string;
  portId: string;
  carrierId: string;
}

/** Контейнеры открыты (`container.requires`). */
export const containersOpen = (state: GameState): boolean => meetsRequires(state, cfg.requires);

/** Мест в контейнере: `slots` × стат `containerSlots` (перк «+1 машина»), с округлением. */
export const containerSlots = (state: GameState): number => Math.max(1, Math.round(cfg.slots * statMod(state, 'containerSlots')));

/** Контейнер, в котором лежит машина, или null. */
export const containerOf = (state: GameState, carId: string): Container | null => state.containers.open.find((c) => c.carIds.includes(carId)) ?? null;

/** Открытый контейнер этого маршрута, где ещё есть место. */
export const containerFor = (state: GameState, r: ContainerRoute): Container | null =>
  state.containers.open.find((c) => c.countryId === r.countryId && c.portId === r.portId && c.carrierId === r.carrierId && c.carIds.length < containerSlots(state)) ?? null;

/**
 * Фрахт всего контейнера: базовые места × фрахт ро-ро на машину × `freightShare` (полный — дешевле за машину, неполный — за весь).
 * Цена — за сам контейнер: перк «Плотная погрузка» кладёт в тот же контейнер машину сверх базовых мест, и за машину выходит дешевле.
 */
export function containerFreight(state: GameState, car: Car, r: ContainerRoute): number | null {
  const q = shippingQuote(state, { hallId: car.lot.hallId, ...r });
  return q ? Math.round(q.freight * cfg.slots * cfg.freightShare) : null;
}

/** Сколько машина стоит в полном контейнере: перегон и порт — её, фрахт — доля полного. Сравнивается с ро-ро. */
export function fullContainerCost(state: GameState, car: Car, r: ContainerRoute): number | null {
  const q = shippingQuote(state, { hallId: car.lot.hallId, ...r });
  const freight = containerFreight(state, car, r);
  return q && freight !== null ? q.transfer + q.portFee + Math.round(freight / containerSlots(state)) : null;
}

export interface ContainerQuote {
  /** По машинам: перегон + портовый сбор + доля фрахта, и набежавшее хранение. */
  cars: { carId: string; fee: number; storage: number }[];
  freight: number;
  total: number;
  departsAtMs: number;
  arrivesAtMs: number;
}

/** Смета отправки контейнера сейчас (с теми машинами, что в нём есть). null — пустой или маршрут недопустим. */
export function containerQuote(state: GameState, container: Container): ContainerQuote | null {
  const cars = container.carIds.map((id) => state.garage.find((c) => c.id === id)).filter((c): c is Car => Boolean(c));
  if (cars.length === 0) return null;
  const quotes = cars.map((car) => shippingQuote(state, { hallId: car.lot.hallId, countryId: container.countryId, portId: container.portId, carrierId: container.carrierId }));
  if (quotes.some((q) => !q)) return null;
  const freight = containerFreight(state, cars[0]!, container)!;
  const share = Math.floor(freight / cars.length);
  const rows = cars.map((car, i) => {
    const q = quotes[i]!;
    // Остаток от деления фрахта — на первую машину: сумма долей равна фрахту контейнера.
    return { carId: car.id, fee: q.transfer + q.portFee + share + (i === 0 ? freight - share * cars.length : 0), storage: storageDue(state, car) };
  });
  const first = quotes[0]!;
  return { cars: rows, freight, total: rows.reduce((s, r) => s + r.fee + r.storage, 0), departsAtMs: first.departsAtMs, arrivesAtMs: first.arrivesAtMs };
}

export type LoadBlock = 'locked' | 'none' | 'busy' | 'country' | 'route';

/** Почему машину нельзя положить в контейнер этого маршрута (null — можно). */
export function loadBlock(state: GameState, carId: string, r: ContainerRoute): LoadBlock | null {
  if (!containersOpen(state)) return 'locked';
  const car = state.garage.find((c) => c.id === carId);
  if (!car) return 'none';
  if (car.status !== 'in_garage' || car.repair || containerOf(state, carId)) return 'busy';
  const country = countryById.get(r.countryId);
  if (!country || !meetsRequires(state, country.requires) || !countryAccepts(country, car.lot.year)) return 'country';
  if (carrierById.get(r.carrierId)?.own || !shippingQuote(state, { hallId: car.lot.hallId, ...r })) return 'route'; // своё судно ходит само, без контейнеров
  return null;
}
