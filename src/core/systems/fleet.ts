import { carrierById } from '../../data';
import { carrierLoad } from '../logistics/quote';
import { buyOwned, payUpkeep, sellOwned, upkeepPerDay } from '../owned';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type FleetAction = { type: 'fleet.buy'; carrierId: string } | { type: 'fleet.sell'; carrierId: string } | { type: 'fleet.tick' };
export type FleetBlock = 'unknown' | 'owned' | 'locked' | 'funds';

/** Почему судно нельзя купить (null — можно). Для UI и системы. */
export function fleetBuyBlock(state: GameState, carrierId: string): FleetBlock | null {
  const own = carrierById.get(carrierId)?.own;
  if (!own) return 'unknown';
  if (state.fleet.owned.includes(carrierId)) return 'owned';
  if (!meetsRequires(state, own.requires)) return 'locked';
  if (state.money < own.buyCost) return 'funds';
  return null;
}

const upkeepOf = (id: string): number => carrierById.get(id)?.own?.upkeepPerDay ?? 0;

/** Содержание всех своих судов в день. */
export const fleetUpkeepPerDay = (state: GameState): number => upkeepPerDay(state, 'fleet', upkeepOf);

/**
 * Свои суда: покупка, содержание каждый игровой день (в том числе за офлайн-дни), продажа за долю цены — только пустого судна.
 * Не хватило денег на содержание — судно уходит с молотка (без возврата), груз в рейсе доходит.
 */
export const fleetSystem: System<FleetAction> = (state, action) => {
  switch (action?.type) {
    case 'fleet.buy': {
      if (fleetBuyBlock(state, action.carrierId)) return noop(state);
      const own = carrierById.get(action.carrierId)!.own!;
      return { state: buyOwned(state, 'fleet', action.carrierId, own.buyCost), events: [{ type: 'money.changed', delta: -own.buyCost }, { type: 'fleet.bought', carrierId: action.carrierId }] };
    }
    case 'fleet.sell': {
      const own = carrierById.get(action.carrierId)?.own;
      if (!own || !state.fleet.owned.includes(action.carrierId) || carrierLoad(state, action.carrierId) > 0) return noop(state);
      const sold = sellOwned(state, 'fleet', action.carrierId, own.buyCost);
      return { state: sold.state, events: [{ type: 'money.changed', delta: sold.refund }, { type: 'fleet.lost', carrierId: action.carrierId, reason: 'sold' }] };
    }
    case 'fleet.tick':
      return payUpkeep(state, 'fleet', upkeepOf, (carrierId) => ({ type: 'fleet.lost', carrierId, reason: 'unpaid' }));
  }
  return noop(state);
};
