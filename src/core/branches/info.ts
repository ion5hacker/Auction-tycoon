import { branchById } from '../../data';
import type { Effect } from '../../schemas/common';
import type { GameState } from '../state';

/** Источник эффектов для core/effects.ts: филиал действует на дилеров своей страны. */
export const branchEffects = (state: GameState): Effect[] =>
  state.branches.owned.flatMap((id) => {
    const b = branchById.get(id);
    return b ? b.effects.map((e) => ({ ...e, country: b.countryId })) : [];
  });

/** Аренда всех филиалов в день. */
export const branchRentPerDay = (state: GameState): number => state.branches.owned.reduce((sum, id) => sum + (branchById.get(id)?.rentPerDay ?? 0), 0);

/** Есть ли свой филиал в стране. */
export const hasBranchIn = (state: GameState, countryId: string): boolean => state.branches.owned.some((id) => branchById.get(id)?.countryId === countryId);
