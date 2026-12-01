import { balance } from '../../data';
import type { Effect } from '../../schemas/common';
import type { Car } from '../logistics/types';
import type { GameState } from '../state';

/** Разные модели в гараже-коллекции, в порядке появления. */
export const collectedModels = (state: Pick<GameState, 'collection'>): string[] => [...new Set(state.collection.cars.map((c) => c.modelId))];

/** Сколько моделей коллекции дают бонус (не больше `maxModels`). */
export const bonusModels = (state: Pick<GameState, 'collection'>): number => Math.min(balance.collection.maxModels, collectedModels(state).length);

/** Эффекты коллекции (регистрируются в core/effects.ts): `perModel` за каждую разную модель до потолка. */
export const collectionEffects = (state: GameState): Effect[] =>
  Array.from({ length: bonusModels(state) }, () => balance.collection.perModel).flat();

export type KeepBlock = 'none' | 'not_arrived' | 'seized' | 'repair' | 'offer';

/** Почему машину нельзя оставить себе (null — можно): только прибывшую, свободную, без открытого торга с дилером. */
export function keepBlock(state: GameState, car: Car | undefined): KeepBlock | null {
  if (!car) return 'none';
  if (car.status !== 'arrived') return 'not_arrived';
  if (car.seized) return 'seized';
  if (car.repair) return 'repair';
  if (state.sales.offers[car.id]) return 'offer';
  return null;
}
