import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { applyAction, tickAll } from '../game';
import { companyAssets, insolvent } from '../loans/info';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';

const DAY = balance.dayLengthMinutes * 60_000;
const base = (): GameState => ({ ...createInitialState('bankrupt', 0), rank: 3, events: { active: [], generatedThroughDay: 100_000 }, rivals: { stats: {}, day: 100_000, recent: [] } });
const atDay = (s: GameState, day: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: day * DAY } });
const loan = (principal: number, dueDay: number) => ({ id: 'loan-1', bankId: 'small_bank', principal, takenAtMs: 0, dueDay });
const car = (cost: number): Car => ({ id: 'c', lot: mkLot({ id: 'c' }), price: 1, cost, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null });
/** Просрочка дольше льготных дней: на день `due + grace + 1` аккредитация приостановлена. */
const late = (s: GameState, due = 5) => atDay({ ...s, loans: { items: [loan(5_000_000, due)], taken: 1, paidThroughDay: due + balance.loans.graceDays } }, due + balance.loans.graceDays + 1);

describe('банкротство', () => {
  it('тупик: просрочка, долг больше всего имущества — компания банкрот, игра замирает', () => {
    const s = late({ ...base(), money: 3_000, garage: [car(1_100_000)] });
    expect(insolvent(s)).toBe(true);
    const r = tickAll(s);
    expect(r.state.bankruptcy).toMatchObject({ day: s.clock.gameMs / DAY });
    expect(r.events.some((e) => e.type === 'company.bankrupt')).toBe(true);
    // Замерло: ни действий, ни времени.
    const frozen = r.state;
    expect(applyAction(frozen, { type: 'loan.repay', loanId: 'loan-1', amount: 1_000 }).state).toBe(frozen);
    expect(tickAll(atDay(frozen, 400)).state.loans).toEqual(frozen.loans);
  });

  it('имущество покрывает долг — не банкрот, хоть и просрочен (можно продать машины и расплатиться)', () => {
    const s = late({ ...base(), money: 100_000, garage: [car(6_000_000)] });
    expect(companyAssets(s)).toBeGreaterThan(5_000_000);
    expect(insolvent(s)).toBe(false);
    expect(tickAll(s).state.bankruptcy).toBeNull();
  });

  it('долг больше имущества, но в срок или в льготные дни — не банкрот', () => {
    const inTime = atDay({ ...base(), money: 0, loans: { items: [loan(5_000_000, 10)], taken: 1, paidThroughDay: 3 } }, 4);
    expect(tickAll(inTime).state.bankruptcy).toBeNull();
    const grace = atDay({ ...base(), money: 0, loans: { items: [loan(5_000_000, 5)], taken: 1, paidThroughDay: 6 } }, 5 + balance.loans.graceDays);
    expect(tickAll(grace).state.bankruptcy).toBeNull();
  });

  it('имущество: деньги, машины и покупки по цене, ожидаемые оплаты дилеров', () => {
    const s = { ...base(), money: 10, garage: [car(100)], purchases: [{ lot: mkLot(), price: 1, cost: 1_000, wonAtMs: 0 }], receivables: [{ carId: 'x', dealerId: 'dealer_vadim', amount: 10_000, dueAtMs: 1 }] };
    expect(companyAssets(s)).toBe(10 + 100 + 1_000 + 10_000);
  });
});
