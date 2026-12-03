import type { Car } from '../logistics/types';
import type { GameState } from '../state';
import { storageDue } from '../storage/info';

// Отдельно от info.ts: тот — источник эффектов для core/effects.ts, а хранение само считается через эффекты (цикл импорта).
export type KeepBlock = 'none' | 'not_arrived' | 'seized' | 'repair' | 'offer' | 'funds';

/** Почему машину нельзя оставить себе (null — можно): только прибывшую, свободную, без открытого торга с дилером. */
export function keepBlock(state: GameState, car: Car | undefined): KeepBlock | null {
  if (!car) return 'none';
  if (car.status !== 'arrived') return 'not_arrived';
  if (car.seized) return 'seized';
  if (car.repair) return 'repair';
  if (state.sales.offers[car.id]) return 'offer';
  if (state.money < storageDue(state, car)) return 'funds'; // стоянка отпускает машину, только когда хранение оплачено
  return null;
}
