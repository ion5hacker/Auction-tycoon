import type { GameEvent } from '../events';
import { book } from '../ledger';
import type { Car } from '../logistics/types';
import { repairBlock, repairQuote, upgradedLot, type RepairKind } from '../repair/quote';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type RepairAction = { type: 'repair.start'; carId: string; kind: RepairKind } | { type: 'repair.tick' };

const withCar = (state: GameState, car: Car): GameState => ({ ...state, garage: state.garage.map((c) => (c.id === car.id ? car : c)) });

/** Итог ремонта: подготовка поднимает оценку (видимую и истинную) и рыночную цену, ремонт повреждения обнуляет его. */
function finish(car: Car): Car {
  const { repair: done, ...free } = car;
  return done?.kind === 'damage' ? { ...free, damage: 0 } : { ...free, lot: upgradedLot(free.lot) };
}

/**
 * Ремонт и подготовка машин. Деньги списываются сразу и входят в стоимость машины (прибыль сделки считается честно),
 * результат появляется, когда работа закончена (в том числе задним числом при офлайн-догоне).
 */
export const repairSystem: System<RepairAction> = (state, action) => {
  if (action?.type === 'repair.start') {
    const car = state.garage.find((c) => c.id === action.carId);
    if (!car || repairBlock(state, car, action.kind)) return noop(state);
    const q = repairQuote(state, car, action.kind)!;
    const repairing: Car = { ...car, cost: car.cost + q.cost, repair: { kind: action.kind, untilMs: state.clock.gameMs + q.ms } };
    // В книге учёта — вместе с покупкой: это часть стоимости машины.
    return { state: book(withCar(state, repairing), 'purchase', -q.cost, car.id), events: [{ type: 'money.changed', delta: -q.cost }] };
  }
  if (action?.type !== 'repair.tick') return noop(state);
  const done = state.garage.filter((c) => c.repair && c.repair.untilMs <= state.clock.gameMs);
  if (done.length === 0) return noop(state);
  const events: GameEvent[] = [];
  let s = state;
  for (const car of done) {
    s = withCar(s, finish(car));
    events.push({ type: 'car.repaired', carId: car.id, kind: car.repair!.kind });
  }
  return { state: s, events };
};
