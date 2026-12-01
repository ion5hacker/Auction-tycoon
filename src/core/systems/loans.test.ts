import { describe, expect, it } from 'vitest';
import { balance, bankById, banks } from '../../data';
import { forecast, weekReport } from '../finance/report';
import { applyAction, tickAll } from '../game';
import { daySummary } from '../ledger';
import { accreditationSuspended, bankLimit, overdueDays, totalDebt } from '../loans/info';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { placeBlock } from './bidder';
import { repayBlock, takeBlock } from './loans';
import { hall, mkLot, QUIET, started } from '../testing/bidKit';
import { offerBlock } from '../bidding/negotiation';

const DAY = balance.dayLengthMinutes * 60_000;
const small = bankById.get('small_bank')!;
const big = bankById.get('big_bank')!;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...{ ...createInitialState('loans', 0), rank: 3, events: { active: [], generatedThroughDay: 100_000 }, rivals: { stats: {}, day: 100_000, recent: [] } }, ...over });
const atDay = (s: GameState, day: number, frac = 0): GameState => ({ ...s, clock: { ...s.clock, gameMs: (day + frac) * DAY } });
/** Состояние в день N, где курсы уже пересчитаны: пустой тик действительно ничего не меняет. */
const idleAtDay = (day: number): GameState => ({ ...atDay(fresh(), day), fx: { ...fresh().fx, paidThroughDay: day } });
const take = (s: GameState, amount = 1_000_000, bankId = 'small_bank') => applyAction(s, { type: 'loan.take', bankId, amount });
const repay = (s: GameState, amount: number, loanId = 'loan-1') => applyAction(s, { type: 'loan.repay', loanId, amount });

describe('данные банков', () => {
  it('лимит растёт с уровнем игрока', () => {
    expect(bankLimit(small, fresh())).toBe(small.limitBase);
    expect(bankLimit(small, fresh({ level: 4 }))).toBe(small.limitBase + 3 * small.limitPerLevel);
  });
  it('у второго банка ставка ниже, но вход строже', () => {
    expect(big.interestPerDay).toBeLessThan(small.interestPerDay);
    expect(big.requires.officeLevel ?? 0).toBeGreaterThan(small.requires.officeLevel ?? 0);
    expect(banks.length).toBeGreaterThanOrEqual(2);
  });
});

describe('взять кредит', () => {
  it('деньги приходят, долг записан со сроком, в книге вид loan; «итого» не меняется', () => {
    const r = take(fresh());
    expect(r.state.money).toBe(fresh().money + 1_000_000);
    expect(r.state.loans.items).toEqual([{ id: 'loan-1', bankId: 'small_bank', principal: 1_000_000, takenAtMs: 0, dueDay: small.termDays }]);
    expect(totalDebt(r.state)).toBe(1_000_000);
    const sum = daySummary(r.state.ledger, 0);
    expect(sum).toMatchObject({ loans: 1_000_000, net: 0, revenue: 0 });
    expect(r.events).toContainEqual({ type: 'loan.taken', loanId: 'loan-1', amount: 1_000_000 });
  });
  it('нельзя: неизвестный банк, шаг, лимит (общий по банку), закрытый банк', () => {
    expect(takeBlock(fresh(), 'nope', 100_000)).toBe('unknown');
    expect(takeBlock(fresh(), 'small_bank', 150_000)).toBe('step');
    expect(takeBlock(fresh(), 'small_bank', 0)).toBe('step');
    expect(takeBlock(fresh(), 'small_bank', small.limitBase + balance.loans.step)).toBe('limit');
    const half = take(fresh(), small.limitBase - 500_000).state;
    expect(takeBlock(half, 'small_bank', 1_000_000)).toBe('limit'); // уже должны большую часть лимита
    expect(takeBlock(half, 'small_bank', 500_000)).toBeNull();
    expect(takeBlock(fresh(), 'big_bank', 1_000_000)).toBe('locked'); // нужен офис 2-го уровня
    expect(take(fresh(), 1_000_000, 'big_bank').state).toEqual(fresh());
  });
  it('лечит мягкую блокировку: денег нет → кредит → машину можно отправить', () => {
    const lot = mkLot({});
    const car: Car = { id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null };
    const broke = fresh({ money: 0, garage: [car] });
    expect(applyAction(broke, { type: 'ship.dispatch', carId: car.id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state.garage[0]!.status).toBe('in_garage');
    const helped = take(broke, 500_000).state;
    expect(applyAction(helped, { type: 'ship.dispatch', carId: car.id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state.garage[0]!.status).toBe('shipping');
  });
});

describe('проценты', () => {
  it('списываются в начале каждого дня, офлайн — за все пропущенные; в день взятия нет', () => {
    const s = take(fresh({ money: 5_000_000 })).state;
    const interest = Math.round(1_000_000 * small.interestPerDay);
    expect(tickAll(atDay(s, 0, 0.5)).state.money).toBe(s.money);
    const later = tickAll(atDay(s, 3)).state;
    expect(later.money).toBe(s.money - 3 * interest);
    for (const d of [1, 2, 3]) expect(daySummary(later.ledger, d).interest, `day ${d}`).toBe(interest);
    expect(later.loans.items[0]!.principal).toBe(1_000_000);
    expect(tickAll(atDay(later, 3, 0.4)).state.money).toBe(later.money); // повторный тик в тот же день
  });
  it('не хватило денег — проценты прибавляются к долгу', () => {
    const s = { ...take(fresh({ money: 0 })).state, money: 0 };
    const r = tickAll(atDay(s, 1));
    const interest = Math.round(1_000_000 * small.interestPerDay);
    expect(r.state.money).toBe(0);
    expect(r.state.loans.items[0]!.principal).toBe(1_000_000 + interest);
    expect(r.events).toContainEqual({ type: 'loan.capitalized', loanId: 'loan-1', amount: interest });
  });
  it('без кредитов тик ничего не меняет', () => {
    const s = idleAtDay(5);
    expect(tickAll(s).state).toBe(s);
  });
  it('просрочка удваивает ставку с первого дня после срока', () => {
    const s = take(fresh({ money: 50_000_000 })).state;
    const due = small.termDays;
    const day = (n: number) => daySummary(tickAll(atDay(s, n)).state.ledger, n).interest;
    expect(day(due)).toBe(Math.round(1_000_000 * small.interestPerDay));
    expect(day(due + 1)).toBe(Math.round(1_000_000 * small.interestPerDay * balance.loans.overdueMultiplier));
  });
});

describe('погашение', () => {
  it('частично — по шагу; всё — любой остаток; закрытый кредит исчезает', () => {
    const s = take(fresh({ money: 5_000_000 })).state;
    expect(repayBlock(s, 'loan-1', 150_000)).toBe('amount');
    expect(repayBlock(s, 'loan-1', 2_000_000)).toBe('amount');
    expect(repayBlock(s, 'nope', 100_000)).toBe('unknown');
    const part = repay(s, 400_000);
    expect(part.state.loans.items[0]!.principal).toBe(600_000);
    expect(part.state.money).toBe(s.money - 400_000);
    expect(daySummary(part.state.ledger, 0)).toMatchObject({ loans: 1_000_000 - 400_000, net: 0 });
    const odd = { ...part.state, loans: { ...part.state.loans, items: [{ ...part.state.loans.items[0]!, principal: 612_345 }] } };
    const done = repay(odd, 612_345);
    expect(done.state.loans.items).toEqual([]);
    expect(done.events).toContainEqual({ type: 'loan.repaid', loanId: 'loan-1', amount: 612_345, closed: true });
  });
  it('нельзя погасить больше денег, чем есть', () => {
    const s = { ...take(fresh()).state, money: 100_000 };
    expect(repayBlock(s, 'loan-1', 1_000_000)).toBe('funds');
    expect(repay(s, 1_000_000).state).toBe(s);
  });
});

describe('просрочка и аккредитация', () => {
  const overdue = (extra: number) => atDay(take(fresh({ money: 50_000_000 })).state, small.termDays + extra);
  it('в срок и в льготные дни торговать можно; после — аккредитация приостановлена', () => {
    expect(accreditationSuspended(overdue(0))).toBe(false);
    expect(overdueDays(overdue(1), overdue(1).loans.items[0]!)).toBe(1);
    expect(accreditationSuspended(overdue(balance.loans.graceDays))).toBe(false);
    expect(accreditationSuspended(overdue(balance.loans.graceDays + 1))).toBe(true);
  });
  it('приостановка блокирует торги, поручения и переговоры; погашение снимает', () => {
    const s = overdue(balance.loans.graceDays + 1);
    const lot = mkLot({ ...QUIET, id: 'x-0-1', number: 1, day: small.termDays + balance.loans.graceDays + 1 }); // лот сегодняшнего дня
    expect(applyAction(s, { type: 'bid.start', lot, hall }).state.bidding.sessions).toEqual([]);
    expect(placeBlock(s, lot, 250_000)).toBe('suspended');
    expect(offerBlock(started(lot, 'x'), lot.id, 250_000)).toBe('none'); // нет переговоров по лоту — не путаем с приостановкой
    const cured = repay(s, s.loans.items[0]!.principal).state;
    expect(accreditationSuspended(cured)).toBe(false);
    expect(applyAction(cured, { type: 'bid.start', lot, hall }).state.bidding.sessions).not.toEqual([]);
  });
});

describe('прогноз и отчёт', () => {
  it('прогноз складывает зарплаты, аренду и проценты и говорит, хватит ли денег', () => {
    let s = applyAction(fresh({ money: 50_000_000 }), { type: 'staff.hire', roleId: 'bidder' }).state;
    s = applyAction(s, { type: 'office.upgrade' }).state;
    s = take(s, 1_000_000).state;
    const f = forecast(s);
    expect(f.salaries).toBeGreaterThan(0);
    expect(f.rent).toBeGreaterThan(0);
    expect(f.interest).toBe(Math.round(1_000_000 * small.interestPerDay));
    expect(f.total).toBe(f.salaries + f.rent + f.interest);
    expect(f).toMatchObject({ covered: true, shortfall: 0 });
    const poor = forecast({ ...s, money: f.total - 1 });
    expect(poor).toMatchObject({ covered: false, shortfall: 1 });
  });
  it('в прогнозе просроченный кредит дороже', () => {
    const s = atDay(take(fresh({ money: 50_000_000 })).state, small.termDays);
    expect(forecast(s).interest).toBe(Math.round(1_000_000 * small.interestPerDay * balance.loans.overdueMultiplier));
  });
  it('недельный отчёт суммирует 7 дней по видам и не включает кредитные деньги в итог', () => {
    let s = applyAction(fresh({ money: 50_000_000 }), { type: 'staff.hire', roleId: 'bidder' }).state;
    s = take(s, 1_000_000).state;
    s = tickAll(atDay(s, 3)).state;
    const w = weekReport(s);
    expect(w.loans).toBe(1_000_000);
    expect(w.interest).toBe(3 * Math.round(1_000_000 * small.interestPerDay));
    expect(w.salaries).toBeGreaterThan(0);
    expect(w.net).toBe(-(w.purchases + w.freight + w.salaries + w.office + w.interest) + w.revenue);
  });
  it('детерминирован', () => {
    const play = () => tickAll(atDay(take(fresh({ money: 9_000_000 })).state, 20)).state;
    expect(play()).toEqual(play());
  });
});
