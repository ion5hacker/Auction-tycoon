import { countryById } from '../../data';
import { shippingQuote } from '../logistics/quote';
import { addLedger } from '../ledger';
import type { GameEvent } from '../events';
import { meetsRequires } from '../requires';
import { noop, type System } from './types';

export type LogisticsAction =
  | { type: 'ship.dispatch'; carId: string; countryId: string; portId: string; carrierId: string }
  | { type: 'ship.tick' };

/**
 * Логистика: отправка машины выбранным маршрутом (порт + перевозчик) и доставка по таймеру игровых часов.
 * Цена и время — `shippingQuote`; расписание рейсов и риск повреждений — следующие задачи.
 */
export const logisticsSystem: System<LogisticsAction> = (state, action) => {
  if (action?.type === 'ship.dispatch') {
    const car = state.garage.find((c) => c.id === action.carId);
    const country = countryById.get(action.countryId);
    if (!car || car.status !== 'in_garage' || !country || !meetsRequires(state, country.requires)) return noop(state);
    const quote = shippingQuote(state, { hallId: car.lot.hallId, countryId: country.id, portId: action.portId, carrierId: action.carrierId });
    if (!quote || state.money < quote.total) return noop(state);
    const now = state.clock.gameMs;
    const shipment = { countryId: country.id, portId: action.portId, carrierId: action.carrierId, departedAtMs: now, arrivesAtMs: now + quote.travelMs, fee: quote.total };
    return {
      state: addLedger({
        ...state,
        money: state.money - quote.total,
        garage: state.garage.map((c) => (c === car ? { ...c, status: 'shipping', shipment } : c)),
      }, { atMs: now, kind: 'freight', amount: -quote.total, carId: car.id }),
      events: [{ type: 'money.changed', delta: -quote.total }],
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
