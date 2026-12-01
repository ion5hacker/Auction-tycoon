import { countryAccepts } from '../market/age';
import { balance, carrierById, countryById } from '../../data';
import { statMod } from '../effects';
import type { Car } from '../logistics/types';
import { Rng } from '../rng';
import type { GameState } from '../state';
import { carrierFull, shippingQuote } from '../logistics/quote';
import { addLedger } from '../ledger';
import type { GameEvent } from '../events';
import { meetsRequires } from '../requires';
import { noop, type System } from './types';

export type LogisticsAction =
  | { type: 'ship.dispatch'; carId: string; countryId: string; portId: string; carrierId: string }
  | { type: 'ship.tick' };

/**
 * Повреждение при перевозке: шанс = риск перевозчика × эффекты (`damageRisk`), размер — доля цены из баланса.
 * Бросок на отдельном потоке от (сид, машина): результат не зависит от того, когда игрок открыл игру.
 */
function rollDamage(state: GameState, car: Car): number {
  const carrier = carrierById.get(car.shipment?.carrierId ?? '');
  if (!carrier) return 0;
  const rng = Rng.from(`${state.seed}:${car.id}:damage`);
  if (rng.float() >= Math.min(1, carrier.damageRisk * statMod(state, 'damageRisk'))) return 0;
  const { minShare, maxShare } = balance.logistics.damage;
  return Math.round((minShare + rng.float() * (maxShare - minShare)) * 100) / 100;
}

/**
 * Логистика: отправка машины выбранным маршрутом (порт + перевозчик) и доставка по таймеру игровых часов.
 * Цена, время и расписание — `shippingQuote`; при прибытии бросок на повреждение (`rollDamage`).
 */
export const logisticsSystem: System<LogisticsAction> = (state, action) => {
  if (action?.type === 'ship.dispatch') {
    const car = state.garage.find((c) => c.id === action.carId);
    const country = countryById.get(action.countryId);
    if (!car || car.status !== 'in_garage' || !country || !meetsRequires(state, country.requires) || !countryAccepts(country, car.lot.year) || carrierFull(state, action.carrierId)) return noop(state);
    const quote = shippingQuote(state, { hallId: car.lot.hallId, countryId: country.id, portId: action.portId, carrierId: action.carrierId });
    if (!quote || state.money < quote.total) return noop(state);
    const now = state.clock.gameMs;
    // Машина ждёт ближайший рейс перевозчика: `departedAtMs` — время вылета (может быть в будущем).
    const shipment = { countryId: country.id, portId: action.portId, carrierId: action.carrierId, departedAtMs: quote.departsAtMs, arrivesAtMs: quote.arrivesAtMs, fee: quote.total };
    return {
      state: addLedger({
        ...state,
        money: state.money - quote.total,
        garage: state.garage.map((c) => (c === car ? { ...c, status: 'shipping', shipment } : c)),
      }, { atMs: now, kind: 'freight', amount: -quote.total, carId: car.id }),
      events: [{ type: 'money.changed', delta: -quote.total }, { type: 'ship.sent', carId: car.id, countryId: country.id }],
    };
  }

  if (action?.type === 'ship.tick') {
    const now = state.clock.gameMs;
    const events: GameEvent[] = [];
    const garage = state.garage.map((c) => {
      if (c.status !== 'shipping' || !c.shipment || c.shipment.arrivesAtMs > now) return c;
      events.push({ type: 'ship.arrived', shipId: c.id });
      const damage = rollDamage(state, c);
      if (damage > 0) events.push({ type: 'ship.damaged', shipId: c.id, damage });
      return { ...c, status: 'arrived' as const, damage };
    });
    return events.length ? { state: { ...state, garage }, events } : noop(state);
  }

  return noop(state);
};
