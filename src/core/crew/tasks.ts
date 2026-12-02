import { auctionById, auctions, balance, countries, staffRoleById } from '../../data';
import type { CrewTask, Employee } from '../../schemas/staff';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';

/** Задание нового сотрудника: закупщик — первый свой зал с живыми торгами; агент — первая открытая страна без агента. */
export function defaultTask(state: GameState, roleId: string): CrewTask | undefined {
  const kind = staffRoleById.get(roleId)?.work?.kind;
  if (kind === 'buy') {
    const hall = auctions.find((h) => h.mode === 'live' && state.halls.joined.includes(h.id)) ?? auctions[0]!;
    const d = balance.crew.buy;
    return { kind: 'buy', hallId: hall.id, classes: [], minGrade: d.minGrade, maxPrice: d.maxPrice, margin: d.margin };
  }
  if (kind === 'sell') {
    const taken = new Set(state.staff.hired.flatMap((e) => (e.task?.kind === 'sell' ? [e.task.countryId] : [])));
    const open = countries.filter((c) => meetsRequires(state, c.requires));
    const country = open.find((c) => !taken.has(c.id)) ?? open[0] ?? countries[0]!;
    return { kind: 'sell', countryId: country.id, minMargin: balance.crew.sell.minMargin };
  }
  return undefined;
}

/** Задание подходит сотруднику: вид совпадает с работой роли, зал — с живыми торгами, страна существует. */
export function taskFits(e: Employee, task: CrewTask): boolean {
  const kind = staffRoleById.get(e.roleId)?.work?.kind;
  if (kind !== task.kind) return false;
  if (task.kind === 'buy') return auctionById.get(task.hallId)?.mode === 'live' && task.maxPrice >= 0;
  return countries.some((c) => c.id === task.countryId);
}
