import { balance, staffRoleById, traits } from '../../data';
import { dayOf } from '../clock';
import { addLedger } from '../ledger';
import { officeSeats } from '../office/info';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { Employee } from '../../schemas/staff';
import type { GameEvent } from '../events';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type StaffAction =
  | { type: 'staff.hire'; roleId: string }
  | { type: 'staff.fire'; employeeId: string }
  | { type: 'staff.tick' };

const dayMs = (): number => balance.dayLengthMinutes * 60_000;

export type HireBlock = 'unknown' | 'locked' | 'seats' | 'funds';

/** Почему найм невозможен (null — можно). Для UI и системы. */
export function hireBlock(state: GameState, roleId: string): HireBlock | null {
  const role = staffRoleById.get(roleId);
  if (!role) return 'unknown';
  if (!meetsRequires(state, role.requires)) return 'locked';
  if (state.staff.hired.length >= officeSeats(state)) return 'seats';
  if (state.money < role.hireFee) return 'funds';
  return null;
}

/** Выбор 1–2 разных черт по весам. */
function drawTraits(rng: Rng): string[] {
  const { min, max } = balance.staff.traitsPerHire;
  const count = Math.min(rng.int(min, max), traits.length);
  const pool = [...traits];
  const out: string[] = [];
  while (out.length < count) {
    let x = rng.float() * pool.reduce((s, t) => s + t.weight, 0);
    const i = Math.max(0, pool.findIndex((t) => (x -= t.weight) < 0));
    out.push(pool[i]!.id);
    pool.splice(i, 1);
  }
  return out;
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
      };
      const next = addLedger(
        {
          ...state,
          rng: rng.state,
          money: state.money - role.hireFee,
          staff: {
            hired: [...state.staff.hired, emp],
            hiredTotal: state.staff.hiredTotal + 1,
            // новичок получает первую зарплату со следующего дня, прошлые дни без штата не считаются
            paidThroughDay: Math.max(state.staff.paidThroughDay, dayOf(state.clock.gameMs, dayMs())),
          },
        },
        { atMs: state.clock.gameMs, kind: 'salary', amount: -role.hireFee, carId: emp.id },
      );
      return { state: next, events: [{ type: 'money.changed', delta: -role.hireFee }, { type: 'staff.hired', employeeId: emp.id, roleId: emp.roleId }] };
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
      const today = dayOf(s.clock.gameMs, dayMs());
      if (s.staff.hired.length === 0 || today <= s.staff.paidThroughDay) return events.length ? { state: s, events } : noop(state);
      for (let day = state.staff.paidThroughDay + 1; day <= today; day++) {
        const dayStart = day * dayMs();
        for (const emp of s.staff.hired.filter((e) => e.hiredAtMs < dayStart)) {
          const pay = staffRoleById.get(emp.roleId)?.salaryPerDay ?? 0;
          if (s.money >= pay) {
            s = addLedger({ ...s, money: s.money - pay }, { atMs: dayStart, kind: 'salary', amount: -pay, carId: emp.id });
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
