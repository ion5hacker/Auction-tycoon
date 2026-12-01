import { balance } from '../../data';
import type { Employee, StaffLoad } from '../../schemas/staff';
import type { GameEvent } from '../events';
import type { GameState } from '../state';
import { isTired, lotsAtOnce } from './effects';

/**
 * Выгорание (шаг 12б). Нагрузка копится за открытый игровой день (`staff.load`): сколько поручений взяли биддеры
 * и сколько сгорело. В начале следующего дня она раздаётся работающим биддерам пропорционально их «местам»
 * (лотам сразу): сверх нормы — усталость, без перегрузки — отдых. Дни без нагрузки (в том числе офлайн) — отдых.
 */

const cfg = () => balance.staff.burnout;
const clamp = (x: number): number => Math.min(100, Math.max(0, Math.round(x)));
/** Не работает (учится или в отпуске) — нагрузки нет, усталость не меняется. */
const away = (e: Employee): boolean => Boolean(e.trainingUntilMs || e.restUntilMs);

/** Сколько усталости прибавит (минус — снимет) день с такой нагрузкой; `atOnce` — места сотрудника, `total` — всех биддеров. */
export function dayFatigueDelta(load: Pick<StaffLoad, 'lots' | 'overdue'>, atOnce: number, total: number): number {
  const c = cfg();
  if (atOnce === 0 || total === 0) return -c.recoveryPerDay;
  const share = (load.lots * atOnce) / total;
  const overdue = (load.overdue * atOnce) / total;
  const over = share - c.comfortLotsPerDay * atOnce;
  if (over <= 0 && overdue === 0) return -c.recoveryPerDay;
  return Math.max(0, over) * c.fatiguePerLot + overdue * c.fatiguePerOverdue;
}

/** Новая усталость сотрудников + события «устал» и «ушёл». Ушедшие убираются из штата. */
function applyFatigue(state: GameState, delta: (e: Employee) => number, events: GameEvent[]): GameState {
  const hired: Employee[] = [];
  for (const e of state.staff.hired) {
    if (away(e)) {
      hired.push(e);
      continue;
    }
    const fatigue = clamp(e.fatigue + delta(e));
    if (fatigue >= cfg().quitAt) {
      events.push({ type: 'staff.left', employeeId: e.id, reason: 'burnout' });
      continue;
    }
    if (!isTired(e) && isTired({ fatigue })) events.push({ type: 'staff.tired', employeeId: e.id });
    hired.push(fatigue === e.fatigue ? e : { ...e, fatigue });
  }
  return { ...state, staff: { ...state.staff, hired } };
}

/**
 * Закрыть все дни до `day` (не включая): нагрузка открытого дня раздаётся биддерам, пустые дни между ним и `day` — отдых.
 * Открывает `day` с нулевой нагрузкой. День уже открыт или штата нет — без изменений.
 */
export function closeDaysUntil(state: GameState, day: number, events: GameEvent[]): GameState {
  const { load } = state.staff;
  // Без штата раздавать нечего: день не открываем, чтобы тик пустого офиса не менял состояние.
  if (day <= load.day || state.staff.hired.length === 0) return state;
  let s = state;
  if (load.day >= 0) {
    const total = s.staff.hired.filter((e) => !away(e)).reduce((sum, e) => sum + lotsAtOnce(e), 0);
    s = applyFatigue(s, (e) => dayFatigueDelta(load, lotsAtOnce(e), total), events);
    const idle = day - load.day - 1;
    if (idle > 0) s = applyFatigue(s, () => -cfg().recoveryPerDay * idle, events);
  }
  return { ...s, staff: { ...s.staff, load: { day, lots: 0, overdue: 0 } } };
}

/** Учесть события дня: взятые биддером поручения и сгоревшие (день кончился). Поздний день сначала закрывает прошлые. */
export function countLoad(state: GameState, gameEvents: readonly GameEvent[], events: GameEvent[]): GameState {
  let s = state;
  for (const ev of gameEvents) {
    const overdue = ev.type === 'bidder.dropped' && ev.reason === 'day_over';
    if (ev.type !== 'bidder.took' && !overdue) continue;
    s = closeDaysUntil(s, ev.day, events);
    const l = s.staff.load;
    s = { ...s, staff: { ...s.staff, load: ev.type === 'bidder.took' ? { ...l, lots: l.lots + 1 } : { ...l, overdue: l.overdue + 1 } } };
  }
  return s;
}
