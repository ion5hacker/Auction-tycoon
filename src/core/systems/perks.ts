import { perkById } from '../../data';
import { perkPoints } from '../perks/info';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type PerkAction = { type: 'perk.buy'; perkId: string };

export type PerkBlock = 'unknown' | 'owned' | 'after' | 'locked' | 'points';

/** Почему перк нельзя взять (null — можно). Для UI и системы. */
export function perkBlock(state: GameState, perkId: string): PerkBlock | null {
  const p = perkById.get(perkId);
  if (!p) return 'unknown';
  if (state.perks.owned.includes(perkId)) return 'owned';
  if (!p.after.every((id) => state.perks.owned.includes(id))) return 'after';
  if (!meetsRequires(state, p.requires)) return 'locked';
  if (perkPoints(state) < p.cost) return 'points';
  return null;
}

/** Перки: покупка за очки уровней. Бонусы считает не эта система, а effects.ts (`perkEffects`). */
export const perksSystem: System<PerkAction> = (state, action) => {
  if (action?.type !== 'perk.buy' || perkBlock(state, action.perkId)) return noop(state);
  return {
    state: { ...state, perks: { owned: [...state.perks.owned, action.perkId] } },
    events: [{ type: 'perk.bought', perkId: action.perkId }],
  };
};
