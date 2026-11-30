import { perkById } from '../../data';
import type { Effect } from '../../schemas/common';
import type { GameState } from '../state';

/** Очки перков уже потрачены. */
export const spentPoints = (state: GameState): number =>
  state.perks.owned.reduce((sum, id) => sum + (perkById.get(id)?.cost ?? 0), 0);

/** Свободные очки: по одному за каждый уровень после первого, минус потраченные. */
export const perkPoints = (state: GameState): number => state.level - 1 - spentPoints(state);

/** Эффекты купленных перков (регистрируются в core/effects.ts). */
export const perkEffects = (state: GameState): Effect[] => state.perks.owned.flatMap((id) => perkById.get(id)?.effects ?? []);
