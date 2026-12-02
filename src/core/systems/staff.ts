import { balance, staffRoleById, traits, worldEventById } from '../../data';
import { book } from '../ledger';
import { officeSeats } from '../office/info';
import { closeDaysUntil, countLoad } from '../staff/burnout';
import { salaryOf, trainingQuote } from '../staff/effects';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { CrewTask, Employee } from '../../schemas/staff';
import { defaultTask, taskFits } from '../crew/tasks';
import type { GameEvent } from '../events';
import type { GameState } from '../state';
import { noop, type System } from './types';
import { DAY_MS, dayStartMs, gameDay } from '../day';

export type StaffAction =
  | { type: 'staff.hire'; roleId: string }
  | { type: 'staff.fire'; employeeId: string }
  /** Отправить на обучение до следующего уровня (платно; пока учится — не работает). */
  | { type: 'staff.train'; employeeId: string }
  /** Отпуск на `balance.staff.burnout.restDays`: не работает, зарплата идёт, потом усталость 0. */
  | { type: 'staff.rest'; employeeId: string }
  /** Задание закупщику (правило) или агенту (страна и порог); другой вид или чужая роль — без изменений. */
  | { type: 'staff.task'; employeeId: string; task: CrewTask }
  /** Роутер передаёт события систем: штат считает по ним нагрузку биддеров. */
  | { type: 'staff.events'; events: readonly GameEvent[] }
  | { type: 'staff.tick' };


export type HireBlock = 'unknown' | 'retired' | 'locked' | 'seats' | 'funds';
export type TrainBlock = 'unknown' | 'max' | 'training' | 'resting' | 'funds';
export type RestBlock = 'unknown' | 'training' | 'resting' | 'fresh';

/** Почему найм невозможен (null — можно). Для UI и системы. */
export function hireBlock(state: GameState, roleId: string): HireBlock | null {
  const role = staffRoleById.get(roleId);
  if (!role) return 'unknown';
  if (role.retired) return 'retired';
  if (!meetsRequires(state, role.requires)) return 'locked';
  if (state.staff.hired.length >= officeSeats(state)) return 'seats';
  if (state.money < role.hireFee) return 'funds';
  return null;
}

/** Почему обучение невозможно (null — можно). */
export function trainBlock(state: GameState, employeeId: string): TrainBlock | null {
  const e = state.staff.hired.find((x) => x.id === employeeId);
  if (!e) return 'unknown';
  if (e.trainingUntilMs) return 'training';
  if (e.restUntilMs) return 'resting';
  const q = trainingQuote(e);
  if (!q) return 'max';
  if (state.money < q.cost) return 'funds';
  return null;
}

/** Почему отпуск невозможен (null — можно): учится, уже отдыхает или совсем не устал. */
export function restBlock(state: GameState, employeeId: string): RestBlock | null {
  const e = state.staff.hired.find((x) => x.id === employeeId);
  if (!e) return 'unknown';
  if (e.trainingUntilMs) return 'training';
  if (e.restUntilMs) return 'resting';
  return e.fatigue > 0 ? null : 'fresh';
}

/** Выбор 1–2 разных черт по весам. */
function drawTraits(rng: Rng): string[] {
  const { min, max } = balance.staff.traitsPerHire;
  const count = Math.min(rng.int(min, max), traits.length);
  const pool = [...traits];
  const out: string[] = [];
  while (out.length < count) {
    const i = rng.weighted(pool.map((t) => t.weight));
    out.push(pool[i]!.id);
    pool.splice(i, 1);
  }
  return out;
}

/**
 * Конкурент переманивает сотрудника (событие с `poach`): удержать — премия в `retainDays` его зарплат, если деньги есть;
 * нет — уходит. Решение автоматическое: событие короткое, а игрок может быть не в игре.
 */
function resistPoach(state: GameState, eventId: string, employeeId: string, events: GameEvent[]): GameState {
  const poach = worldEventById.get(eventId)?.poach;
  const e = state.staff.hired.find((x) => x.id === employeeId);
  if (!poach || !e) return state;
  const bonus = Math.round(salaryOf(e) * poach.retainDays);
  if (state.money >= bonus) {
    events.push({ type: 'money.changed', delta: -bonus }, { type: 'staff.retained', employeeId, bonus });
    return book(state, 'salary', -bonus, employeeId);
  }
  events.push({ type: 'staff.left', employeeId, reason: 'poached' });
  return { ...state, staff: { ...state.staff, hired: state.staff.hired.filter((x) => x.id !== employeeId) } };
}

/**
 * Штат: найм (плата + черты), увольнение и зарплата. Зарплата списывается в начале каждого игрового дня
 * за тех, кто был нанят раньше этого дня (в том числе за дни офлайн); не хватило денег — сотрудник уходит.
 * Бонусы штата считает не эта система, а effects.ts (`staffEffects`).
 */
export const staffSystem: System<StaffAction> = (state, action) => {
  switch (action?.type) {
    case 'staff.hire': {
      if (hireBlock(state, action.roleId)) return noop(state);
      const role = staffRoleById.get(action.roleId)!;
      const rng = new Rng(state.rng);
      const emp: Employee = {
        id: `${role.id}-${state.staff.hiredTotal + 1}`,
        roleId: role.id,
        level: 1,
        traits: drawTraits(rng),
        hiredAtMs: state.clock.gameMs,
        trainingUntilMs: null,
        fatigue: 0,
        restUntilMs: null,
      };
      const task = defaultTask(state, role.id);
      if (task) emp.task = task;
      const staff = {
        ...state.staff,
        hired: [...state.staff.hired, emp],
        hiredTotal: state.staff.hiredTotal + 1,
        // новичок получает первую зарплату со следующего дня, прошлые дни без штата не считаются
        paidThroughDay: Math.max(state.staff.paidThroughDay, gameDay(state)),
      };
      const next = book({ ...state, rng: rng.state, staff }, 'salary', -role.hireFee, emp.id);
      return { state: next, events: [{ type: 'money.changed', delta: -role.hireFee }, { type: 'staff.hired', employeeId: emp.id, roleId: emp.roleId }] };
    }

    case 'staff.task': {
      const e = state.staff.hired.find((x) => x.id === action.employeeId);
      if (!e || !taskFits(e, action.task)) return noop(state);
      const hired = state.staff.hired.map((x) => (x === e ? { ...x, task: action.task } : x));
      return { state: { ...state, staff: { ...state.staff, hired } }, events: [] };
    }

    case 'staff.train': {
      if (trainBlock(state, action.employeeId)) return noop(state);
      const e = state.staff.hired.find((x) => x.id === action.employeeId)!;
      const q = trainingQuote(e)!;
      const until = state.clock.gameMs + q.ms;
      const hired = state.staff.hired.map((x) => (x === e ? { ...x, trainingUntilMs: until } : x));
      const next = book({ ...state, staff: { ...state.staff, hired } }, 'salary', -q.cost, e.id);
      return { state: next, events: [{ type: 'money.changed', delta: -q.cost }] };
    }
    case 'staff.rest': {
      if (restBlock(state, action.employeeId)) return noop(state);
      const until = state.clock.gameMs + Math.round(balance.staff.burnout.restDays * DAY_MS);
      const hired = state.staff.hired.map((x) => (x.id === action.employeeId ? { ...x, restUntilMs: until } : x));
      return { state: { ...state, staff: { ...state.staff, hired } }, events: [] };
    }
    case 'staff.events': {
      const events: GameEvent[] = [];
      let next = countLoad(state, action.events, events);
      for (const e of action.events) if (e.type === 'world.started' && e.target) next = resistPoach(next, e.eventId, e.target, events);
      return next === state ? noop(state) : { state: next, events };
    }
    case 'staff.fire': {
      if (!state.staff.hired.some((e) => e.id === action.employeeId)) return noop(state);
      return {
        state: { ...state, staff: { ...state.staff, hired: state.staff.hired.filter((e) => e.id !== action.employeeId) } },
        events: [{ type: 'staff.left', employeeId: action.employeeId, reason: 'fired' }],
      };
    }

    case 'staff.tick': {
      let s = state;
      const events: GameEvent[] = [];
      // Офис уменьшился: места сверх лимита освобождаются, последние нанятые уходят первыми.
      const seats = officeSeats(s);
      if (s.staff.hired.length > seats) {
        for (const e of s.staff.hired.slice(seats)) events.push({ type: 'staff.left', employeeId: e.id, reason: 'office' });
        s = { ...s, staff: { ...s.staff, hired: s.staff.hired.slice(0, seats) } };
      }
      // Обучение закончилось — уровень растёт, сотрудник снова работает (в том числе задним числом при офлайн-догоне).
      if (s.staff.hired.some((e) => e.trainingUntilMs && e.trainingUntilMs <= s.clock.gameMs)) {
        const hired = s.staff.hired.map((e) => {
          if (!e.trainingUntilMs || e.trainingUntilMs > s.clock.gameMs) return e;
          events.push({ type: 'staff.trained', employeeId: e.id, level: e.level + 1 });
          return { ...e, level: e.level + 1, trainingUntilMs: null };
        });
        s = { ...s, staff: { ...s.staff, hired } };
      }
      // Отпуск закончился — усталость снята, снова работает.
      if (s.staff.hired.some((e) => e.restUntilMs && e.restUntilMs <= s.clock.gameMs)) {
        const hired = s.staff.hired.map((e) => {
          if (!e.restUntilMs || e.restUntilMs > s.clock.gameMs) return e;
          events.push({ type: 'staff.rested', employeeId: e.id });
          return { ...e, fatigue: 0, restUntilMs: null };
        });
        s = { ...s, staff: { ...s.staff, hired } };
      }
      const today = gameDay(s);
      // Нагрузка прошедших дней раздаётся биддерам (усталость, уход от выгорания), открывается сегодняшний день.
      s = closeDaysUntil(s, today, events);
      if (s.staff.hired.length === 0 || today <= s.staff.paidThroughDay) return s !== state ? { state: s, events } : noop(state);
      for (let day = state.staff.paidThroughDay + 1; day <= today; day++) {
        const dayStart = dayStartMs(day);
        for (const emp of s.staff.hired.filter((e) => e.hiredAtMs < dayStart)) {
          const pay = salaryOf(emp);
          if (s.money >= pay) {
            s = book(s, 'salary', -pay, emp.id, dayStart);
            events.push({ type: 'money.changed', delta: -pay });
          } else {
            s = { ...s, staff: { ...s.staff, hired: s.staff.hired.filter((e) => e.id !== emp.id) } };
            events.push({ type: 'staff.left', employeeId: emp.id, reason: 'unpaid' });
          }
        }
      }
      return { state: { ...s, staff: { ...s.staff, paidThroughDay: today } }, events };
    }
  }
  return noop(state);
};
