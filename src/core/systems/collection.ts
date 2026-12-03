import { keepBlock } from '../collection/keep';
import { book } from '../ledger';
import { storageDue } from '../storage/info';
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
  const storage = storageDue(state, car!); // хранение в стране прибытия — до того, как машина уйдёт со стоянки
  const s = book({ ...state, garage: state.garage.filter((c) => c.id !== car!.id), collection: { cars: [...state.collection.cars, kept] } }, 'storage', -storage, car!.id);
  return {
    state: s,
    events: [...(storage > 0 ? [{ type: 'money.changed' as const, delta: -storage }] : []), { type: 'car.kept', carId: car!.id, modelId: lot.modelId }],
  };
};
