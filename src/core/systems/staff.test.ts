import { describe, expect, it } from 'vitest';
import { balance, staffRoleById, traitById, traits } from '../../data';
import { daySummary } from '../ledger';
import { statMod } from '../effects';
import { applyAction, tickAll } from '../game';
import { hasStaff, payrollPerDay } from '../staff/effects';
import { createInitialState, type GameState } from '../state';
import { officeSeats } from '../office/info';
import { hireBlock } from './staff';

const DAY = balance.dayLengthMinutes * 60_000;
const bidder = staffRoleById.get('bidder')!;
const translator = staffRoleById.get('translator')!;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...{ ...createInitialState('staff', 0), rank: 3, events: { active: [], generatedThroughDay: 100_000 }, rivals: { stats: {}, day: 100_000, recent: [] } }, ...over });
/** Состояние в день N, где курсы уже пересчитаны: пустой тик действительно ничего не меняет. */
const idleAtDay = (day: number): GameState => ({ ...atDay(fresh(), day), fx: { ...fresh().fx, paidThroughDay: day } });
const hire = (s: GameState, roleId: string) => applyAction(s, { type: 'staff.hire', roleId });
const atDay = (s: GameState, day: number, frac = 0): GameState => ({ ...s, clock: { ...s.clock, gameMs: (day + frac) * DAY } });

describe('найм', () => {
  it('платит разовую плату, ставит сотрудника с уникальным id и 1–2 чертами из каталога', () => {
    const r = hire(fresh(), 'bidder');
    const e = r.state.staff.hired[0]!;
    expect(r.state.money).toBe(fresh().money - bidder.hireFee);
    expect(e).toMatchObject({ id: 'bidder-1', roleId: 'bidder', level: 1 });
    expect(e.traits.length).toBeGreaterThanOrEqual(balance.staff.traitsPerHire.min);
    expect(e.traits.length).toBeLessThanOrEqual(balance.staff.traitsPerHire.max);
    expect(new Set(e.traits).size).toBe(e.traits.length);
    for (const t of e.traits) expect(traitById.has(t), t).toBe(true);
    expect(r.events).toContainEqual({ type: 'staff.hired', employeeId: 'bidder-1', roleId: 'bidder' });
    expect(daySummary(r.state.ledger, 0).salaries).toBe(bidder.hireFee);
    expect(hasStaff(r.state, 'bidder')).toBe(true);
    expect(hasStaff(r.state, 'translator')).toBe(false);
  });
  it('детерминирован; id не повторяются после увольнения', () => {
    expect(hire(fresh(), 'bidder').state).toEqual(hire(fresh(), 'bidder').state);
    let s = hire(fresh(), 'bidder').state;
    s = applyAction(s, { type: 'staff.fire', employeeId: 'bidder-1' }).state;
    s = hire(s, 'bidder').state;
    expect(s.staff.hired.map((e) => e.id)).toEqual(['bidder-2']);
  });
  it('черты выпадают по весам: частые встречаются чаще редких', () => {
    const count: Record<string, number> = {};
    for (let n = 0; n < 400; n++) {
      for (const t of hire(fresh({ rng: n + 1 }), 'bidder').state.staff.hired[0]!.traits) count[t] = (count[t] ?? 0) + 1;
    }
    const w = (id: string) => traits.find((t) => t.id === id)!.weight;
    const heavy = traits.reduce((a, b) => (w(a.id) >= w(b.id) ? a : b)).id;
    const light = traits.reduce((a, b) => (w(a.id) <= w(b.id) ? a : b)).id;
    expect(count[heavy]).toBeGreaterThan(count[light]!);
  });
  it('нельзя: нет денег, нет мест, неизвестная роль, роль закрыта условием', () => {
    expect(hireBlock(fresh({ money: bidder.hireFee - 1 }), 'bidder')).toBe('funds');
    expect(hireBlock(fresh(), 'cook')).toBe('unknown');
    const full = Array.from({ length: officeSeats(fresh()) }).reduce<GameState>((s) => hire(s, 'translator').state, fresh());
    expect(hireBlock(full, 'bidder')).toBe('seats');
    expect(hire(full, 'bidder').state).toBe(full);
    const saved = bidder.requires;
    (bidder as { requires: unknown }).requires = { rank: 5 };
    try {
      expect(hireBlock(fresh(), 'bidder')).toBe('locked');
    } finally {
      (bidder as { requires: unknown }).requires = saved;
    }
  });
  it('увольнение освобождает место, неизвестный id — ничего', () => {
    const s = hire(fresh(), 'bidder').state;
    expect(applyAction(s, { type: 'staff.fire', employeeId: 'nope' }).state).toBe(s);
    const r = applyAction(s, { type: 'staff.fire', employeeId: 'bidder-1' });
    expect(r.state.staff.hired).toEqual([]);
    expect(r.events).toEqual([{ type: 'staff.left', employeeId: 'bidder-1', reason: 'fired' }]);
  });
});

describe('зарплата', () => {
  const staffed = () => hire(hire(fresh(), 'bidder').state, 'translator').state;
  const payroll = bidder.salaryPerDay + translator.salaryPerDay;

  it('в день найма не платят; на следующий день — один раз', () => {
    const s = staffed();
    const hired = s.money;
    expect(tickAll(atDay(s, 0, 0.9)).state.money).toBe(hired);
    const d1 = tickAll(atDay(s, 1)).state;
    expect(d1.money).toBe(hired - payroll);
    expect(payrollPerDay(d1)).toBe(payroll);
    expect(tickAll(atDay(d1, 1, 0.5)).state.money).toBe(d1.money);
  });
  it('офлайн: пропущенные дни списываются все, каждый в своей строке книги', () => {
    const s = tickAll(atDay(staffed(), 4)).state;
    expect(s.money).toBe(staffed().money - 4 * payroll);
    for (const d of [1, 2, 3, 4]) expect(daySummary(s.ledger, d).salaries, `day ${d}`).toBe(payroll);
    expect(daySummary(s.ledger, 0).salaries).toBe(bidder.hireFee + translator.hireFee);
  });
  it('нет денег — сотрудник уходит, остальных платят', () => {
    const s = staffed();
    const poor = tickAll(atDay({ ...s, money: bidder.salaryPerDay }, 1));
    expect(poor.state.staff.hired.map((e) => e.roleId)).toEqual(['bidder']);
    expect(poor.state.money).toBe(0);
    expect(poor.events).toContainEqual({ type: 'staff.left', employeeId: 'translator-2', reason: 'unpaid' });
  });
  it('без штата тик ничего не меняет; потом нанятому не начисляют задним числом', () => {
    const s = idleAtDay(30);
    expect(tickAll(s).state).toBe(s);
    const hired = hire(s, 'bidder').state;
    expect(tickAll(atDay(hired, 30, 0.5)).state.money).toBe(hired.money);
    expect(tickAll(atDay(hired, 31)).state.money).toBe(hired.money - bidder.salaryPerDay);
  });
});

describe('эффекты штата', () => {
  it('эффекты черт проходят через effects.ts', () => {
    const s = fresh({ staff: { hired: [{ id: 'x-1', roleId: 'bidder', level: 1, traits: ['negotiator', 'thrifty'], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null}], hiredTotal: 1, paidThroughDay: -1, load: { day: -1, lots: 0, overdue: 0 } } });
    expect(statMod(s, 'negotiationChance')).toBeCloseTo(1.1);
    expect(statMod(s, 'freight')).toBeCloseTo(0.95);
    expect(statMod(s, 'salePrice')).toBe(1);
  });
  it('без штата всё по-старому', () => {
    expect(statMod(fresh(), 'negotiationChance')).toBe(1);
  });
});
