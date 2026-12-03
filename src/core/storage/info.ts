import { balance, ports } from '../../data';
import { DAY_MS } from '../day';
import { statMod } from '../effects';
import type { Car } from '../logistics/types';
import type { GameState } from '../state';

const cfg = balance.storage;

/** Стоит ли машина на стоянке: на складе в Японии или прибыла и не продана. В пути и в коллекции хранения нет. */
export const isIdle = (car: Car): boolean => car.status === 'in_garage' || car.status === 'arrived';

/** С какого момента машина стоит: поле v44, а без него — момент оплаты или прибытия. null — машина в пути. */
export function idleSince(car: Car): number | null {
  if (!isIdle(car)) return null;
  if (car.idleSinceMs !== undefined) return car.idleSinceMs;
  return car.status === 'arrived' ? (car.shipment?.arrivesAtMs ?? car.boughtAtMs) : car.boughtAtMs;
}

/** Сколько полных игровых дней машина стоит. */
export function idleDays(state: GameState, car: Car): number {
  const since = idleSince(car);
  return since === null ? 0 : Math.max(0, Math.floor((state.clock.gameMs - since) / DAY_MS));
}

/**
 * Цена дня хранения, иены. В Японии машина стоит там, где дешевле (свой склад в порту делает стоянку бесплатной —
 * стат `storage` в порту склада); в стране прибытия — по ставке за рубежом (свой филиал в стране — дешевле).
 */
export function storageRate(state: GameState, car: Car): number {
  if (car.status === 'in_garage') return Math.round(cfg.japanPerDay * Math.min(...ports.map((p) => statMod(state, 'storage', { port: p.id }))));
  if (car.status === 'arrived') return Math.round(cfg.abroadPerDay * statMod(state, 'storage', { country: car.shipment?.countryId }));
  return 0;
}

/** Сколько дней из простоя платные (после `freeDays` бесплатных). */
export const paidDays = (state: GameState, car: Car): number => Math.max(0, idleDays(state, car) - cfg.freeDays);

/** Сколько хранения набежало: платные дни × цена дня. Платится, когда машина уходит со стоянки. */
export const storageDue = (state: GameState, car: Car): number => paidDays(state, car) * storageRate(state, car);

/** Хранение уже идёт за деньги (бесплатные дни кончились). */
export const storageBilling = (state: GameState, car: Car): boolean => isIdle(car) && idleDays(state, car) >= cfg.freeDays && storageRate(state, car) > 0;

/** Сколько стоянка всех машин прибавляет за день сейчас (только платные). */
export const storagePerDay = (state: GameState): number => state.garage.reduce((sum, c) => sum + (storageBilling(state, c) ? storageRate(state, c) : 0), 0);

/** Сколько набежало на всех машинах (то, что придётся заплатить при отправке и продаже). */
export const storageOwed = (state: GameState): number => state.garage.reduce((sum, c) => sum + storageDue(state, c), 0);
