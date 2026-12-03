import { balance, bankById, branchById, carrierById, offices, staffRoleById, warehouseById } from '../../data';
import { dayStartMs, gameDay } from '../day';
import { dailyRate } from '../loans/info';
import { currentOffice } from '../office/info';
import { upkeepPerDay as ownedUpkeep, type OwnedKey } from '../owned';
import { payrollPerDay } from '../staff/effects';
import { storagePerDay } from '../storage/info';
import type { GameState } from '../state';

/**
 * Расходы компании в день — по тем же правилам, что и списания: зарплаты (`staff.tick`), аренда офиса (`office.tick`),
 * содержание своих складов, судов и филиалов (`payUpkeep`), проценты (`loan.tick`) и хранение машин, которое уже идёт
 * (платится при выходе со стоянки, но копится каждый день).
 */
export interface Upkeep {
  salaries: number;
  rent: number;
  /** Свои склады, суда, филиалы. */
  property: number;
  interest: number;
  storage: number;
  /** Списывается в начале каждого дня: всё, кроме хранения. */
  charged: number;
  total: number;
}

/** Проценты за день по ставке завтрашнего дня (просрочка удваивает ставку, казначей снижает): как спишет `loan.tick`. */
export function interestPerDay(state: GameState): number {
  const tomorrow = { ...state, clock: { ...state.clock, gameMs: dayStartMs(gameDay(state) + 1) } };
  return state.loans.items.reduce((s, l) => s + (bankById.has(l.bankId) ? Math.max(1, Math.round(l.principal * dailyRate(tomorrow, l))) : 0), 0);
}

const PROPERTY: [OwnedKey, (id: string) => number][] = [
  ['warehouses', (id) => warehouseById.get(id)?.rentPerDay ?? 0],
  ['branches', (id) => branchById.get(id)?.rentPerDay ?? 0],
  ['fleet', (id) => carrierById.get(id)?.own?.upkeepPerDay ?? 0],
];

export function upkeepPerDay(state: GameState): Upkeep {
  const salaries = payrollPerDay(state);
  const rent = currentOffice(state).rentPerDay;
  const property = PROPERTY.reduce((sum, [key, of]) => sum + ownedUpkeep(state, key, of), 0);
  const interest = interestPerDay(state);
  const storage = storagePerDay(state);
  const charged = salaries + rent + property + interest;
  return { salaries, rent, property, interest, storage, charged, total: charged + storage };
}

/**
 * Начавшиеся, но ещё не списанные дни: системы списывают в своих тиках, а штат работает раньше них в том же тике —
 * на границе дня деньги на сегодняшние зарплаты ещё на счету. Оценка по сегодняшним ставкам.
 */
export function unchargedUpkeep(state: GameState): number {
  const today = gameDay(state);
  const behind = (paidThroughDay: number) => Math.max(0, today - paidThroughDay);
  const u = upkeepPerDay(state);
  const property = PROPERTY.reduce((sum, [key, of]) => sum + ownedUpkeep(state, key, of) * behind(state[key].paidThroughDay), 0);
  return u.salaries * behind(state.staff.paidThroughDay) + u.rent * behind(state.office.paidThroughDay) + u.interest * behind(state.loans.paidThroughDay) + property;
}

/** На сколько полных дней хватит денег при нынешних расходах; null — расходов нет. */
export function runwayDays(state: GameState, money: number = state.money): number | null {
  const { total } = upkeepPerDay(state);
  return total > 0 ? Math.max(0, Math.floor(money / total)) : null;
}

/** Сколько дней запаса считать тревожным: меньше — предупреждение при найме и переезде (`balance.finance.runwayWarnDays`). */
export const runwayLow = (days: number | null): boolean => days !== null && days < balance.finance.runwayWarnDays;

/** Запас после найма: взнос уходит сразу, зарплата новичка (первый уровень) добавляется к расходам. */
export function runwayAfterHire(state: GameState, roleId: string): number | null {
  const role = staffRoleById.get(roleId);
  if (!role) return runwayDays(state);
  const newcomer = { id: `${roleId}-preview`, roleId, level: 1, traits: [], hiredAtMs: state.clock.gameMs, trainingUntilMs: null, fatigue: 0, restUntilMs: null };
  const after = { ...state, staff: { ...state.staff, hired: [...state.staff.hired, newcomer] } };
  return runwayDays(after, state.money - role.hireFee);
}

/** Запас после переезда в следующий офис: цена переезда уходит сразу, аренда — новая. */
export function runwayAfterUpgrade(state: GameState): number | null {
  const next = offices.find((o) => o.level === state.office.level + 1);
  if (!next) return runwayDays(state);
  return runwayDays({ ...state, office: { ...state.office, level: next.level } }, state.money - next.upgradeCost);
}
