import { branchById, countryById } from '../../data';
import { buyOwned, payUpkeep, sellOwned } from '../owned';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type BranchAction = { type: 'branch.buy'; branchId: string } | { type: 'branch.sell'; branchId: string } | { type: 'branch.tick' };

export type BranchBlock = 'unknown' | 'owned' | 'locked' | 'funds';

export function buyBlock(state: GameState, id: string): BranchBlock | null {
  const b = branchById.get(id);
  if (!b) return 'unknown';
  if (state.branches.owned.includes(id)) return 'owned';
  const country = countryById.get(b.countryId);
  if (!country || !meetsRequires(state, country.requires) || !meetsRequires(state, b.requires)) return 'locked';
  if (state.money < b.buyCost) return 'funds';
  return null;
}

/**
 * Филиалы в странах дилеров: открытие за разовую цену, аренда каждый игровой день (в том числе за офлайн-дни),
 * продажа возвращает долю цены. Не хватило денег на аренду — филиал закрывается. Бонусы дилерам страны — через core/effects.ts.
 */
export const branchesSystem: System<BranchAction> = (state, action) => {
  switch (action?.type) {
    case 'branch.buy': {
      if (buyBlock(state, action.branchId)) return noop(state);
      const b = branchById.get(action.branchId)!;
      return { state: buyOwned(state, 'branches', b.id, b.buyCost), events: [{ type: 'money.changed', delta: -b.buyCost }, { type: 'branch.opened', branchId: b.id }] };
    }
    case 'branch.sell': {
      const b = branchById.get(action.branchId);
      if (!b || !state.branches.owned.includes(b.id)) return noop(state);
      const sold = sellOwned(state, 'branches', b.id, b.buyCost);
      return { state: sold.state, events: [{ type: 'money.changed', delta: sold.refund }, { type: 'branch.closed', branchId: b.id, reason: 'sold' }] };
    }
    case 'branch.tick':
      return payUpkeep(state, 'branches', (id) => branchById.get(id)?.rentPerDay ?? 0, (branchId) => ({ type: 'branch.closed', branchId, reason: 'unpaid' }));
  }
  return noop(state);
};
