import { balance, carrierById } from '../../data';
import { dayOf } from '../clock';
import type { GameEvent } from '../events';
import { addLedger } from '../ledger';
import { carrierLoad } from '../logistics/quote';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type FleetAction = { type: 'fleet.buy'; carrierId: string } | { type: 'fleet.sell'; carrierId: string } | { type: 'fleet.tick' };
export type FleetBlock = 'unknown' | 'owned' | 'locked' | 'funds' | 'busy';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
// В книге учёта суда идут вместе с офисными расходами, складами и залами (отдельной статьи пока нет).
const charge = (s: GameState, amount: number, atMs: number, ref: string): GameState => addLedger({ ...s, money: s.money - amount }, { atMs, kind: 'office', amount: -amount, carId: ref });

/** Почему судно нельзя купить (null — можно). Для UI и системы. */
export function fleetBuyBlock(state: GameState, carrierId: string): FleetBlock | null {
  const own = carrierById.get(carrierId)?.own;
  if (!own) return 'unknown';
  if (state.fleet.owned.includes(carrierId)) return 'owned';
  if (!meetsRequires(state, own.requires)) return 'locked';
  if (state.money < own.buyCost) return 'funds';
  return null;
}

/** Содержание всех своих судов в день. */
export const fleetUpkeepPerDay = (state: GameState): number => state.fleet.owned.reduce((sum, id) => sum + (carrierById.get(id)?.own?.upkeepPerDay ?? 0), 0);

/**
 * Свои суда: покупка, содержание каждый игровой день (в том числе за офлайн-дни), продажа за долю цены — только пустого судна.
 * Не хватило денег на содержание — судно уходит с молотка (без возврата), груз в рейсе доходит.
 */
export const fleetSystem: System<FleetAction> = (state, action) => {
  const now = state.clock.gameMs;
  switch (action?.type) {
    case 'fleet.buy': {
      if (fleetBuyBlock(state, action.carrierId)) return noop(state);
      const own = carrierById.get(action.carrierId)!.own!;
      const first = state.fleet.owned.length === 0;
      const paidThroughDay = first ? dayOf(now, dayMs()) : state.fleet.paidThroughDay; // содержание — со следующего дня
      const s = charge({ ...state, fleet: { owned: [...state.fleet.owned, action.carrierId], paidThroughDay } }, own.buyCost, now, action.carrierId);
      return { state: s, events: [{ type: 'money.changed', delta: -own.buyCost }, { type: 'fleet.bought', carrierId: action.carrierId }] };
    }
    case 'fleet.sell': {
      const own = carrierById.get(action.carrierId)?.own;
      if (!own || !state.fleet.owned.includes(action.carrierId) || carrierLoad(state, action.carrierId) > 0) return noop(state);
      const refund = Math.round(own.buyCost * balance.office.refundShare);
      const s = charge({ ...state, fleet: { ...state.fleet, owned: state.fleet.owned.filter((x) => x !== action.carrierId) } }, -refund, now, action.carrierId);
      return { state: s, events: [{ type: 'money.changed', delta: refund }, { type: 'fleet.lost', carrierId: action.carrierId, reason: 'sold' }] };
    }
    case 'fleet.tick': {
      if (state.fleet.owned.length === 0) return noop(state);
      const today = dayOf(now, dayMs());
      if (today <= state.fleet.paidThroughDay) return noop(state);
      let s = state;
      const events: GameEvent[] = [];
      for (let day = state.fleet.paidThroughDay + 1; day <= today; day++) {
        for (const id of [...s.fleet.owned]) {
          const upkeep = carrierById.get(id)?.own?.upkeepPerDay ?? 0;
          if (upkeep === 0) continue;
          if (s.money >= upkeep) {
            s = charge(s, upkeep, day * dayMs(), id);
            events.push({ type: 'money.changed', delta: -upkeep });
          } else {
            s = { ...s, fleet: { ...s.fleet, owned: s.fleet.owned.filter((x) => x !== id) } };
            events.push({ type: 'fleet.lost', carrierId: id, reason: 'unpaid' });
          }
        }
      }
      return { state: { ...s, fleet: { ...s.fleet, paidThroughDay: today } }, events };
    }
  }
  return noop(state);
};
