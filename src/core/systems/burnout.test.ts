import { describe, expect, it } from 'vitest';
import { balance, traits } from '../../data';
import { applyAction, tickAll } from '../game';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { statMod } from '../effects';
import { dayFatigueDelta } from '../staff/burnout';
import { bidderCapacity, hasStaff, isTired } from '../staff/effects';
import { mkLot, QUIET } from '../testing/bidKit';
import { restBlock } from './staff';

const DAY = balance.dayLengthMinutes * 60_000;
const cfg = balance.staff.burnout;
const base = (): GameState => ({ ...createInitialState('burn', 0), rank: 3, money: 50_000_000 });
const hire = (s: GameState, roleId: string) => applyAction(s, { type: 'staff.hire', roleId }).state;
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
const emp = (s: GameState, i = 0) => s.staff.hired[i]!;
const withFatigue = (s: GameState, fatigue: number, level = 1): GameState => ({
  ...s,
  staff: { ...s.staff, hired: s.staff.hired.map((e, i) => (i === 0 ? { ...e, fatigue, level } : e)) },
});
/** День `day` с нагрузкой: `lots` взятых поручений и `overdue` сгоревших — как их прислали бы системы. */
const loadDay = (s: GameState, day: number, lots: number, overdue = 0): GameState =>
  applyAction(s, {
    type: 'staff.events',
    events: [
      ...Array.from({ length: lots }, (_, i) => ({ type: 'bidder.took' as const, lotId: `l-${day}-${i}`, day })),
      ...Array.from({ length: overdue }, (_, i) => ({ type: 'bidder.dropped' as const, lotId: `o-${day}-${i}`, reason: 'day_over' as const, day })),
    ],
  }).state;

describe('выгорание: усталость за день', () => {
  it('в пределах нормы — отдых; сверх — усталость за каждый лишний лот; просрочки — всегда усталость', () => {
    const norm = cfg.comfortLotsPerDay;
    expect(dayFatigueDelta({ lots: norm, overdue: 0 }, 1, 1)).toBe(-cfg.recoveryPerDay);
    expect(dayFatigueDelta({ lots: norm + 3, overdue: 0 }, 1, 1)).toBe(3 * cfg.fatiguePerLot);
    expect(dayFatigueDelta({ lots: 0, overdue: 2 }, 1, 1)).toBe(2 * cfg.fatiguePerOverdue);
    // Биддер 2-го уровня (два места) держит вдвое больше; двое биддеров делят нагрузку по местам.
    expect(dayFatigueDelta({ lots: 2 * norm, overdue: 0 }, 2, 2)).toBe(-cfg.recoveryPerDay);
    expect(dayFatigueDelta({ lots: 3 * norm, overdue: 0 }, 1, 3)).toBe(-cfg.recoveryPerDay);
    // Не биддер (мест нет) — всегда отдыхает.
    expect(dayFatigueDelta({ lots: 100, overdue: 9 }, 0, 1)).toBe(-cfg.recoveryPerDay);
  });

  it('нагрузка дня раздаётся на тике следующего дня; пустые дни (и офлайн) снимают усталость', () => {
    let s = at(hire(base(), 'bidder'), 0.5 * DAY);
    s = tickAll(s).state; // открывает день 0
    s = loadDay(s, 0, cfg.comfortLotsPerDay + 5);
    expect(s.staff.load).toEqual({ day: 0, lots: cfg.comfortLotsPerDay + 5, overdue: 0 });
    s = tickAll(at(s, 1.1 * DAY)).state;
    expect(emp(s).fatigue).toBe(5 * cfg.fatiguePerLot);
    expect(s.staff.load).toEqual({ day: 1, lots: 0, overdue: 0 });
    // Три игровых дня без поручений — три дня отдыха (до нуля).
    s = tickAll(at(s, 4.1 * DAY)).state;
    expect(emp(s).fatigue).toBe(Math.max(0, 5 * cfg.fatiguePerLot - 3 * cfg.recoveryPerDay));
  });

  it('событие за новый день само закрывает прошлый (офлайн-догон в одном тике)', () => {
    let s = tickAll(at(hire(base(), 'bidder'), 0.5 * DAY)).state;
    s = loadDay(s, 0, cfg.comfortLotsPerDay + 2);
    s = loadDay(s, 1, 1);
    expect(emp(s).fatigue).toBe(2 * cfg.fatiguePerLot);
    expect(s.staff.load).toMatchObject({ day: 1, lots: 1 });
  });

  it('настоящие поручения: биддер взял лоты — это нагрузка его дня', () => {
    let s = tickAll(at(hire(base(), 'bidder'), 0)).state;
    const n = cfg.comfortLotsPerDay + 2;
    for (let i = 1; i <= n; i++) {
      const lot: Lot = mkLot({ ...QUIET, id: `b-0-${i}`, number: i, seconds: 60 });
      s = applyAction(s, { type: 'bidder.place', lot, limit: 250_000 }).state;
    }
    s = tickAll(at(s, 0.9 * DAY)).state;
    expect(s.staff.load).toMatchObject({ day: 0, lots: n });
    s = tickAll(at(s, 1.01 * DAY)).state;
    expect(emp(s).fatigue).toBe(2 * cfg.fatiguePerLot);
  });
});

describe('выгорание: последствия', () => {
  it('порог «устал» — событие; уставший работает как 1-й уровень, эффекты ослаблены', () => {
    let s = tickAll(at(hire(base(), 'bidder'), 0.5 * DAY)).state;
    s = withFatigue(s, cfg.tiredAt - 1, 2);
    expect(bidderCapacity(s)).toBe(2);
    s = loadDay(s, 0, 0, 1);
    const r = tickAll(at(s, 1.1 * DAY));
    expect(r.events).toContainEqual({ type: 'staff.tired', employeeId: emp(s).id });
    expect(isTired(emp(r.state))).toBe(true);
    expect(bidderCapacity(r.state)).toBe(1);

    const insp = hire(base(), 'inspector');
    const as = (level: number, fatigue: number, traits: string[] = []) => ({ ...insp, staff: { ...insp.staff, hired: [{ ...emp(insp), traits, level, fatigue }] } });
    // Бонусы уровня у уставшего выключены.
    expect(statMod(as(3, 0), 'fraudDetection')).toBeGreaterThan(1);
    expect(statMod(as(3, cfg.tiredAt), 'fraudDetection')).toBe(1);
    // Эффекты черт — × tiredEffectFactor.
    const trait = traits.find((x) => x.effects.length > 0)!;
    const fx = trait.effects[0]!;
    expect(statMod(as(1, 0, [trait.id]), fx.stat) - 1).toBeCloseTo(fx.mod);
    expect(statMod(as(1, cfg.tiredAt, [trait.id]), fx.stat) - 1).toBeCloseTo(fx.mod * cfg.tiredEffectFactor);
  });

  it('на пороге ухода сотрудник уходит (staff.left: burnout)', () => {
    let s = tickAll(at(hire(base(), 'bidder'), 0.5 * DAY)).state;
    s = withFatigue(s, cfg.quitAt - 1);
    s = loadDay(s, 0, 0, 1);
    const r = tickAll(at(s, 1.1 * DAY));
    expect(r.events).toContainEqual({ type: 'staff.left', employeeId: emp(s).id, reason: 'burnout' });
    expect(r.state.staff.hired).toEqual([]);
  });

  it('отпуск: не работает (зарплата идёт), по окончании усталость 0; бодрого не отправить', () => {
    let s = tickAll(at(hire(base(), 'bidder'), 0.5 * DAY)).state;
    expect(restBlock(s, emp(s).id)).toBe('fresh');
    s = withFatigue(s, 70);
    expect(restBlock(s, emp(s).id)).toBeNull();
    s = applyAction(s, { type: 'staff.rest', employeeId: emp(s).id }).state;
    expect(emp(s).restUntilMs).toBe(0.5 * DAY + cfg.restDays * DAY);
    expect(restBlock(s, emp(s).id)).toBe('resting');
    expect(hasStaff(s, 'bidder')).toBe(false);
    const money = s.money;
    const r = tickAll(at(s, emp(s).restUntilMs! + 1));
    expect(emp(r.state)).toMatchObject({ fatigue: 0, restUntilMs: null });
    expect(r.events).toContainEqual({ type: 'staff.rested', employeeId: emp(s).id });
    expect(r.state.money).toBeLessThan(money); // зарплата за отпуск
    expect(hasStaff(r.state, 'bidder')).toBe(true);
  });
});
