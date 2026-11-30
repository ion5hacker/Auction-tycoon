import { balance, branchById, countryById } from '../../data';
import { dayOf } from '../clock';
import type { GameEvent } from '../events';
import { addLedger } from '../ledger';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type BranchAction = { type: 'branch.buy'; branchId: string } | { type: 'branch.sell'; branchId: string } | { type: 'branch.tick' };

export type BranchBlock = 'unknown' | 'owned' | 'locked' | 'funds';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
// В книге учёта филиалы идут вместе с офисными расходами, складами и судами (отдельной статьи пока нет).
const charge = (s: GameState, amount: number, atMs: number, ref: string): GameState => addLedger({ ...s, money: s.money - amount }, { atMs, kind: 'office', amount: -amount, carId: ref });

export function buyBlock(state: GameState, id: string): BranchBlock | null {
  const w = branchById.get(id);
  if (!w) return 'unknown';
  if (state.branches.owned.includes(id)) return 'owned';
  const country = countryById.get(w.countryId);
  if (!country || !meetsRequires(state, country.requires) || !meetsRequires(state, w.requires)) return 'locked';
  if (state.money < w.buyCost) return 'funds';
  return null;
}

/**
 * Филиалы в странах дилеров: открытие за разовую цену, аренда каждый игровой день (в том числе за офлайн-дни),
 * продажа возвращает долю цены. Не хватило денег на аренду — филиал закрывается. Бонусы дилерам страны — через core/effects.ts.
 */
export const branchesSystem: System<BranchAction> = (state, action) => {
  const now = state.clock.gameMs;
  switch (action?.type) {
    case 'branch.buy': {
      if (buyBlock(state, action.branchId)) return noop(state);
      const w = branchById.get(action.branchId)!;
      const first = state.branches.owned.length === 0;
      const paidThroughDay = first ? dayOf(now, dayMs()) : state.branches.paidThroughDay; // первая покупка: аренда с завтрашнего дня
      const s = charge({ ...state, branches: { owned: [...state.branches.owned, w.id], paidThroughDay } }, w.buyCost, now, w.id);
      return { state: s, events: [{ type: 'money.changed', delta: -w.buyCost }, { type: 'branch.opened', branchId: w.id }] };
    }
    case 'branch.sell': {
      const w = branchById.get(action.branchId);
      if (!w || !state.branches.owned.includes(w.id)) return noop(state);
      const refund = Math.round(w.buyCost * balance.office.refundShare);
      const s = charge({ ...state, branches: { ...state.branches, owned: state.branches.owned.filter((x) => x !== w.id) } }, -refund, now, w.id);
      return { state: s, events: [{ type: 'money.changed', delta: refund }, { type: 'branch.closed', branchId: w.id, reason: 'sold' }] };
    }
    case 'branch.tick': {
      if (state.branches.owned.length === 0) return noop(state);
      const today = dayOf(now, dayMs());
      if (today <= state.branches.paidThroughDay) return noop(state);
      let s = state;
      const events: GameEvent[] = [];
      for (let day = state.branches.paidThroughDay + 1; day <= today; day++) {
        for (const id of [...s.branches.owned]) {
          const w = branchById.get(id);
          if (!w || w.rentPerDay === 0) continue;
          if (s.money >= w.rentPerDay) {
            s = charge(s, w.rentPerDay, day * dayMs(), w.id);
            events.push({ type: 'money.changed', delta: -w.rentPerDay });
          } else {
            s = { ...s, branches: { ...s.branches, owned: s.branches.owned.filter((x) => x !== id) } };
            events.push({ type: 'branch.closed', branchId: id, reason: 'unpaid' });
          }
        }
      }
      return { state: { ...s, branches: { ...s.branches, paidThroughDay: today } }, events };
    }
  }
  return noop(state);
};
