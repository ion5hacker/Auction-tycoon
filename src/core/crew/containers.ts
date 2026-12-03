import { balance } from '../../data';
import { containerFor, containerOf, containersOpen, containerSlots, fullContainerCost, type ContainerRoute } from '../containers/info';
import { DAY_MS } from '../day';
import type { Car } from '../logistics/types';
import { routeOptions } from '../logistics/quote';
import type { GameAction } from '../router';
import type { GameState } from '../state';
import { idleSince } from '../storage/info';
import { bestDestination } from './value';

type Get = () => GameState;
type Did = (action: GameAction) => boolean;

/** Машины на складе, которые можно отправить или положить в контейнер; дольше стоящие — первыми. */
export const waitingCars = (s: GameState): Car[] =>
  s.garage.filter((c) => c.status === 'in_garage' && !c.repair && !containerOf(s, c.id)).sort((a, b) => (idleSince(a) ?? 0) - (idleSince(b) ?? 0));

/** Маршрут контейнера в страну для машины: открытый контейнер с местом, иначе самый дешёвый за машину в полном контейнере. */
function containerRoute(s: GameState, car: Car, countryId: string): { route: ContainerRoute; cost: number; open: boolean } | null {
  let best: { route: ContainerRoute; cost: number; open: boolean } | null = null;
  for (const o of routeOptions(countryId)) {
    const route = { countryId, ...o };
    const cost = fullContainerCost(s, car, route);
    if (cost === null) continue;
    const open = Boolean(containerFor(s, route));
    if (!best || (open && !best.open) || (open === best.open && cost < best.cost)) best = { route, cost, open };
  }
  return best;
}

/**
 * Логист и контейнеры: полный контейнер отправляет (если не ушёл сам — не хватало денег), неполный — когда у машин в нём
 * кончились бесплатные дни хранения. Машину кладёт в контейнер, когда за неё в полном контейнере выходит дешевле ро-ро;
 * новый контейнер открывает, только если в ту же страну ждёт ещё машина — иначе одной машине выгоднее ро-ро сразу.
 */
export function packContainers(get: Get, did: Did): void {
  if (!containersOpen(get())) return;
  for (const box of [...get().containers.open]) {
    const s = get();
    const waited = s.clock.gameMs - box.openedAtMs >= balance.storage.freeDays * DAY_MS;
    if (box.carIds.length >= containerSlots(s) || waited) did({ type: 'container.send', containerId: box.id });
  }
  const s0 = get();
  const dest = new Map(waitingCars(s0).map((c) => [c.id, bestDestination(s0, c.lot)]));
  const byCountry = (countryId: string) => [...dest.values()].filter((d) => d?.countryId === countryId).length;
  for (const car of waitingCars(s0)) {
    const s = get();
    const d = dest.get(car.id);
    if (!d || d.value <= d.quote.total || containerOf(s, car.id)) continue;
    const pick = containerRoute(s, car, d.countryId);
    if (!pick || pick.cost >= d.quote.total || (!pick.open && byCountry(d.countryId) < 2)) continue;
    did({ type: 'container.load', carId: car.id, ...pick.route });
  }
}
