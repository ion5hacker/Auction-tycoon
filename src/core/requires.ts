import { countries } from '../data';
import type { Requires } from '../schemas/common';
import type { GameState } from './state';

/** Условие разблокировки из данных ({ "requires": { "rank": 3, "staff": ["lawyer"] } }): все поля должны выполняться. */
export function meetsRequires(state: GameState, r: Requires): boolean {
  if (r.rank !== undefined && state.rank < r.rank) return false;
  if (r.money !== undefined && state.money < r.money) return false;
  if (r.staff && !r.staff.every((role) => state.staff.hired.some((e) => e.roleId === role))) return false;
  if (r.officeLevel !== undefined && state.office.level < r.officeLevel) return false;
  if (r.deals !== undefined && state.sales.stats.deals < r.deals) return false;
  if (r.reputation !== undefined && state.reputation < r.reputation) return false;
  if (r.countries !== undefined && countries.filter((c) => meetsRequires(state, c.requires)).length < r.countries) return false;
  return true;
}
