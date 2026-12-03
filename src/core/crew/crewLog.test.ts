import { describe, expect, it } from 'vitest';
import { auctions, balance } from '../../data';
import { dayStartMs } from '../day';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { isAuctionDay } from '../lots/generate';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';

// Видимость работы штата (C1): итоги дня по видам дел, лента последних дел и событие `crew.done`.
const hall = auctions.find((h) => h.id === 'tokyo_central')!;
const DAY = [...Array(14).keys()].find((d) => isAuctionDay(hall, d))!;
const world = (over: Partial<GameState> = {}): GameState => {
  const s = createInitialState('crewlog', 0);
  return {
    ...s,
    rank: 4,
    money: 50_000_000,
    office: { ...s.office, level: 3, paidThroughDay: 100_000 },
    events: { active: [], generatedThroughDay: 100_000 },
    rivals: { stats: {}, day: 100_000, recent: [] },
    clock: { ...s.clock, gameMs: dayStartMs(DAY) + 1 },
    fx: { ...s.fx, paidThroughDay: 100_000 },
    staff: { ...s.staff, paidThroughDay: 100_000 },
    ...over,
  };
};
const hire = (s: GameState, ...roles: string[]) => roles.reduce((st, roleId) => applyAction(st, { type: 'staff.hire', roleId }).state, s);
const lotOf = (id: string) => mkLot({ id, hallId: hall.id, modelId: 'tomowa_hybria', year: 2021, grade: '4', marketPrice: 1_500_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const ship = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false };
const car = (id: string, o: Partial<Car> = {}): Car => ({ id, lot: lotOf(id), price: 1, cost: 300_000, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null, ...o });

describe('видимость работы штата', () => {
  it('итоги дня по видам: отправила, оплатила, продала, поставила поручения; событие на каждое дело; лента — новые сверху', () => {
    const s0 = hire(world({ garage: [car('g1'), car('a1', { status: 'arrived', shipment: ship })], purchases: [{ lot: lotOf('p1'), price: 500_000, cost: 550_000, wonAtMs: 0 }] }), 'logistician', 'sales_agent', 'buyer');
    const r = tickAll(s0);
    const { work, log } = r.state.crew;
    expect(work.ship).toBeGreaterThanOrEqual(1);
    expect(work.pay).toBe(1);
    expect(work.sell).toBe(1);
    expect(work.order).toBeGreaterThan(0);
    expect(work.repay).toBe(0);
    const done = r.events.filter((e) => e.type === 'crew.done');
    expect(done).toHaveLength(work.ship + work.pay + work.sell + work.order);
    expect(done.find((e) => e.work === 'sell')).toMatchObject({ roleId: 'sales_agent', modelId: 'tomowa_hybria' });
    expect(log.length).toBe(Math.min(balance.crew.logSize, done.length));
    expect(log[0]!.work).toBe(done.at(-1)!.work); // последнее дело — первым
  });

  it('казначей: «погасила кредит»; новый день — итоги с нуля, лента остаётся', () => {
    const loan = { id: 'l1', bankId: 'big_bank', principal: 1_000_000, takenAtMs: 0, dueDay: DAY };
    const r = tickAll(hire(world({ loans: { items: [loan], taken: 1, paidThroughDay: 100_000 } }), 'treasurer')).state;
    expect(r.crew.work.repay).toBe(1);
    expect(r.crew.log[0]).toMatchObject({ work: 'repay', roleId: 'treasurer' });
    const next = applyAction({ ...r, clock: { ...r.clock, gameMs: dayStartMs(DAY + 1) + 1 } }, { type: 'crew.did', employeeId: r.staff.hired[0]!.id }).state;
    expect(next.crew.work.repay).toBe(0);
    expect(next.crew.log).toEqual(r.crew.log);
  });

  it('лента не длиннее `crew.logSize`; дело несуществующего сотрудника не пишется', () => {
    let s = hire(world(), 'logistician');
    const id = s.staff.hired[0]!.id;
    for (let i = 0; i < balance.crew.logSize + 3; i++) s = applyAction(s, { type: 'crew.done', employeeId: id, work: 'ship' }).state;
    expect(s.crew.log).toHaveLength(balance.crew.logSize);
    expect(s.crew.work.ship).toBe(balance.crew.logSize + 3);
    expect(applyAction(s, { type: 'crew.done', employeeId: 'nobody', work: 'ship' }).state).toBe(s);
  });
});
