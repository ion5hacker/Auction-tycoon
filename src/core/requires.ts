import type { Requires } from '../schemas/common';
import type { GameState } from './state';

/**
 * Условие разблокировки из данных ({ "requires": { "rank": 3 } }). Проверяются только те поля,
 * для которых в состоянии уже есть данные; сотрудники и офис появятся в Этапе 2 — пока их
 * требование считается невыполнимым, чтобы контент не открылся раньше времени.
 */
export function meetsRequires(state: GameState, r: Requires): boolean {
  if (r.rank !== undefined && state.rank < r.rank) return false;
  if (r.money !== undefined && state.money < r.money) return false;
  if (r.staff && r.staff.length > 0) return false;
  if (r.officeLevel !== undefined && r.officeLevel > 1) return false;
  return true;
}
