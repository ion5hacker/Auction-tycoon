import { balance, staffRoleById, traitById } from '../../data';
import type { Effect } from '../../schemas/common';
import type { Employee } from '../../schemas/staff';
import type { GameState } from '../state';
import { DAY_MS } from '../day';

/** Сотрудники, которые сейчас работают: кто на обучении или в отпуске — не работает (эффекты и способности выключены). */
export const workingStaff = (state: GameState): Employee[] => state.staff.hired.filter((e) => !e.trainingUntilMs && !e.restUntilMs);

/** Устал (усталость ≥ `balance.staff.burnout.tiredAt`): бонусы уровня выключены, эффекты ослаблены. */
export const isTired = (e: Pick<Employee, 'fatigue'>): boolean => e.fatigue >= balance.staff.burnout.tiredAt;

/** Уровень, на котором сотрудник сейчас работает: уставший — как новичок (1-й). */
const workLevel = (e: Employee): number => (isTired(e) ? 1 : e.level);

/**
 * Эффекты штата: постоянные бонусы роли, бонусы уровня (мод × (уровень − 1)) и черты — только у работающих.
 * У уставшего бонусов уровня нет, а моды роли и черт умножены на `tiredEffectFactor`.
 */
export function staffEffects(state: GameState): Effect[] {
  return workingStaff(state).flatMap((e) => {
    const role = staffRoleById.get(e.roleId);
    const level = workLevel(e);
    const levelUp = (role?.perLevel ?? []).map((fx) => ({ ...fx, mod: fx.mod * (level - 1) }));
    const all = [...(role?.effects ?? []), ...(level > 1 ? levelUp : []), ...e.traits.flatMap((id) => traitById.get(id)?.effects ?? [])];
    const k = isTired(e) ? balance.staff.burnout.tiredEffectFactor : 1;
    return k === 1 ? all : all.map((fx) => ({ ...fx, mod: fx.mod * k }));
  });
}

/** Есть ли в штате работающий сотрудник этой роли (биддер, переводчик… читают это в своих системах). */
export const hasStaff = (state: GameState, roleId: string): boolean => workingStaff(state).some((e) => e.roleId === roleId);

/** Сколько лотов сотрудник ведёт одновременно по поручениям (0 — не биддер); уставший — без прибавки за уровень. */
export const lotsAtOnce = (e: Employee): number => {
  const role = staffRoleById.get(e.roleId);
  return role?.parallelLots ? role.parallelLots + (role.parallelLotsPerLevel ?? 0) * (workLevel(e) - 1) : 0;
};

/** Сколько лотов биддеры ведут одновременно: `parallelLots` роли + прибавка за уровень, у работающих (0 — биддера нет). */
export const bidderCapacity = (state: GameState): number => workingStaff(state).reduce((sum, e) => sum + lotsAtOnce(e), 0);

/** Зарплата сотрудника за день: растёт с уровнем (`balance.staff.salaryGrowthPerLevel`). */
export const salaryOf = (e: Pick<Employee, 'roleId' | 'level'>): number => {
  const base = staffRoleById.get(e.roleId)?.salaryPerDay ?? 0;
  return Math.round(base * (1 + balance.staff.salaryGrowthPerLevel * (e.level - 1)));
};

/** Зарплата всех сотрудников за день (на обучении тоже платится). */
export function payrollPerDay(state: GameState): number {
  return state.staff.hired.reduce((sum, e) => sum + salaryOf(e), 0);
}

/** Цена и срок (мс) следующего уровня; null — роль не обучается или уровень уже предельный. */
export function trainingQuote(e: Pick<Employee, 'roleId' | 'level'>): { cost: number; ms: number; toLevel: number } | null {
  const t = staffRoleById.get(e.roleId)?.training;
  if (!t || e.level >= t.maxLevel) return null;
  return { cost: t.cost * e.level, ms: Math.round(t.days * e.level * DAY_MS), toLevel: e.level + 1 };
}
