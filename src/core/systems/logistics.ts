import { auctionById, countryById } from '../../data';
import { statMod } from '../effects';
import type { GameState } from '../state';
import { addLedger } from '../ledger';
import type { GameEvent } from '../events';
import { meetsRequires } from '../requires';
import { noop, type System } from './types';

export type LogisticsAction =
  | { type: 'ship.dispatch'; carId: string; countryId: string }
  | { type: 'ship.tick' };

/** Перегон от зала + фрахт до страны. Платится при отправке. */
export function shippingFee(state: GameState, hallId: string, countryId: string): number | null {
  const hall = auctionById.get(hallId);
  const country = countryById.get(countryId);
  return hall && country ? hall.transferFee + Math.round(country.freightFee * statMod(state, 'freight')) : null;
}

/**
 * Логистика: отправка машины в страну и доставка по таймеру игровых часов.
 * Время в пути — `country.baseShippingMinutes`; перевозчики и порты — Этап 2.
 */
export const logisticsSystem: System<LogisticsAction> = (state, action) => {
  if (action?.type === 'ship.dispatch') {
    const car = state.garage.find((c) => c.id === action.carId);
    const country = countryById.get(action.countryId);
    if (!car || car.status !== 'in_garage' || !country || !meetsRequires(state, country.requires)) return noop(state);
    const fee = shippingFee(state, car.lot.hallId, country.id);
    if (fee === null || state.money < fee) return noop(state);
    const now = state.clock.gameMs;
    return {
      state: addLedger({
        ...state,
        money: state.money - fee,
        garage: state.garage.map((c) =>
          c === car
            ? { ...c, status: 'shipping', shipment: { countryId: country.id, departedAtMs: now, arrivesAtMs: now + Math.round(country.baseShippingMinutes * 60_000 * statMod(state, 'shippingTime')), fee } }
            : c,
        ),
      }, { atMs: now, kind: 'freight', amount: -fee, carId: car.id }),
      events: [{ type: 'money.changed', delta: -fee }],
    };
  }

  if (action?.type === 'ship.tick') {
    const now = state.clock.gameMs;
    const events: GameEvent[] = [];
    const garage = state.garage.map((c) => {
      if (c.status !== 'shipping' || !c.shipment || c.shipment.arrivesAtMs > now) return c;
      events.push({ type: 'ship.arrived', shipId: c.id });
      return { ...c, status: 'arrived' as const };
    });
    return events.length ? { state: { ...state, garage }, events } : noop(state);
  }

  return noop(state);
};
