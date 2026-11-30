import { furnitureById, offices } from '../../data';
import type { Effect } from '../../schemas/common';
import type { OfficeLevel } from '../../schemas/offices';
import type { GameState } from '../state';

/** Текущий уровень офиса из данных. */
export function currentOffice(state: GameState): OfficeLevel {
  return offices[Math.min(state.office.level, offices.length) - 1]!;
}

/** Следующий уровень или null на самом верху. */
export const nextOffice = (state: GameState): OfficeLevel | null => offices[state.office.level] ?? null;

/** Сколько сотрудников вмещает офис. */
export const officeSeats = (state: GameState): number => currentOffice(state).seats;

/** Эффекты мебели (регистрируются в core/effects.ts). */
export function furnitureEffects(state: GameState): Effect[] {
  return state.office.furniture.flatMap((id) => furnitureById.get(id)?.effects ?? []);
}
