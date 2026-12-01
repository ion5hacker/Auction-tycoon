import { staffRoleById, traitById } from '../../data';
import type { Effect } from '../../schemas/common';
import type { GameState } from '../state';

/** Эффекты штата: постоянные бонусы роли + эффекты черт каждого сотрудника. */
export function staffEffects(state: GameState): Effect[] {
  return state.staff.hired.flatMap((e) => [
    ...(staffRoleById.get(e.roleId)?.effects ?? []),
    ...e.traits.flatMap((id) => traitById.get(id)?.effects ?? []),
  ]);
}

/** Есть ли в штате сотрудник этой роли (биддер, переводчик… читают это в своих системах). */
export const hasStaff = (state: GameState, roleId: string): boolean => state.staff.hired.some((e) => e.roleId === roleId);

/** Сколько лотов биддеры ведут одновременно: сумма `parallelLots` ролей нанятых (0 — биддера нет). */
export const bidderCapacity = (state: GameState): number =>
  state.staff.hired.reduce((sum, e) => sum + (staffRoleById.get(e.roleId)?.parallelLots ?? 0), 0);

/** Зарплата всех сотрудников за день. */
export function payrollPerDay(state: GameState): number {
  return state.staff.hired.reduce((sum, e) => sum + (staffRoleById.get(e.roleId)?.salaryPerDay ?? 0), 0);
}
