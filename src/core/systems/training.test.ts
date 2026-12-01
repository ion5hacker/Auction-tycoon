import { describe, expect, it } from 'vitest';
import { balance, staffRoleById } from '../../data';
import { applyAction, tickAll } from '../game';
import { createInitialState, type GameState } from '../state';
import { statMod } from '../effects';
import { bidderCapacity, hasStaff, payrollPerDay, salaryOf, trainingQuote } from '../staff/effects';
import { trainBlock } from './staff';

const DAY = balance.dayLengthMinutes * 60_000;
const base = (): GameState => ({ ...createInitialState('train', 0), rank: 3, money: 10_000_000 });
const hire = (s: GameState, roleId: string) => applyAction(s, { type: 'staff.hire', roleId }).state;
const emp = (s: GameState) => s.staff.hired[0]!;
const train = (s: GameState) => applyAction(s, { type: 'staff.train', employeeId: emp(s).id });
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });

describe('обучение сотрудников', () => {
  it('цена и срок — из данных роли × текущий уровень; деньги списаны, сотрудник учится', () => {
    const s = hire(base(), 'inspector');
    const role = staffRoleById.get('inspector')!;
    expect(trainingQuote(emp(s))).toEqual({ cost: role.training!.cost, ms: role.training!.days * DAY, toLevel: 2 });
    const r = train(s);
    expect(s.money - r.state.money).toBe(role.training!.cost);
    expect(emp(r.state).trainingUntilMs).toBe(s.clock.gameMs + role.training!.days * DAY);
    const lvl2 = { ...s, staff: { ...s.staff, hired: [{ ...emp(s), level: 2 }] } };
    expect(trainingQuote(emp(lvl2))).toMatchObject({ cost: role.training!.cost * 2, ms: role.training!.days * 2 * DAY, toLevel: 3 });
  });

  it('нельзя: уже учится, предельный уровень, роль не обучается, денег мало', () => {
    const s = hire(base(), 'bidder');
    const learning = train(s).state;
    expect(trainBlock(learning, emp(learning).id)).toBe('training');
    const max = { ...s, staff: { ...s.staff, hired: [{ ...emp(s), level: staffRoleById.get('bidder')!.training!.maxLevel }] } };
    expect(trainBlock(max, emp(max).id)).toBe('max');
    expect(trainBlock({ ...s, money: 0 }, emp(s).id)).toBe('funds');
    expect(train({ ...s, money: 0 }).state.money).toBe(0);
  });

  it('пока учится — не работает: способности и эффекты выключены; зарплата идёт', () => {
    const s = hire(base(), 'bidder');
    expect(bidderCapacity(s)).toBe(1);
    const learning = train(s).state;
    expect(hasStaff(learning, 'bidder')).toBe(false);
    expect(bidderCapacity(learning)).toBe(0);
    expect(payrollPerDay(learning)).toBe(salaryOf(emp(learning)));
  });

  it('срок вышел — уровень растёт на тике (и офлайн, задним числом), событие staff.trained; биддер 2-го уровня ведёт два лота', () => {
    const s = train(hire(base(), 'bidder')).state;
    const r = tickAll(at(s, emp(s).trainingUntilMs! + 10 * DAY));
    expect(emp(r.state)).toMatchObject({ level: 2, trainingUntilMs: null, fatigue: 0, restUntilMs: null });
    expect(r.events).toContainEqual({ type: 'staff.trained', employeeId: emp(s).id, level: 2 });
    expect(bidderCapacity(r.state)).toBe(2);
  });

  it('бонусы уровня: мод × (уровень − 1); зарплата растёт с уровнем', () => {
    const s = hire(base(), 'inspector');
    const lvl = (n: number) => ({ ...s, staff: { ...s.staff, hired: [{ ...emp(s), traits: [], level: n }] } });
    const per = staffRoleById.get('inspector')!.perLevel![0]!.mod;
    expect(statMod(lvl(1), 'fraudDetection')).toBe(1);
    expect(statMod(lvl(3), 'fraudDetection')).toBeCloseTo(1 + 2 * per);
    const pay = staffRoleById.get('inspector')!.salaryPerDay;
    expect(salaryOf({ roleId: 'inspector', level: 3 })).toBe(Math.round(pay * (1 + 2 * balance.staff.salaryGrowthPerLevel)));
  });
});
