import { keepBlock } from '../collection/info';
import { noop, type System } from './types';

export type CollectionAction = { type: 'collection.keep'; carId: string };

/**
 * Гараж-коллекция: прибывшую машину можно оставить себе вместо продажи. Машина уходит со склада в коллекцию
 * (деньги за неё уже потрачены, выручки не будет); каждая разная модель даёт бонус (см. core/collection/info.ts).
 */
export const collectionSystem: System<CollectionAction> = (state, action) => {
  if (action?.type !== 'collection.keep') return noop(state);
  const car = state.garage.find((c) => c.id === action.carId);
  if (keepBlock(state, car)) return noop(state);
  const { lot } = car!;
  const kept = { carId: car!.id, modelId: lot.modelId, year: lot.year, grade: lot.grade, cost: car!.cost, keptAtMs: state.clock.gameMs };
  return {
    state: { ...state, garage: state.garage.filter((c) => c.id !== car!.id), collection: { cars: [...state.collection.cars, kept] } },
    events: [{ type: 'car.kept', carId: car!.id, modelId: lot.modelId }],
  };
};
