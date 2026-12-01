import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { DAY_MS } from '../day';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { repairBlock, repairQuote } from '../repair/quote';
import { createInitialState, type GameState } from '../state';
import { baseLot } from '../testing/bidKit';

const lot = { ...baseLot, id: 'r1', grade: '4', hidden: { ...baseLot.hidden, trueGrade: '4' }, marketPrice: 1_000_000 };
const shipment = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false };
const car = (o: Partial<Car> = {}): Car => ({ id: 'r1', lot, price: 900_000, cost: 1_000_000, boughtAtMs: 0, damage: 0, status: 'in_garage', shipment: null, seized: null, ...o });
const world = (c: Car, o: Partial<GameState> = {}): GameState => ({ ...createInitialState('rep', 0), money: 5_000_000, garage: [c], ...o });
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
const start = (s: GameState, kind: 'grade' | 'damage') => applyAction(s, { type: 'repair.start', carId: 'r1', kind });
const gm = balance.market.gradeMultiplier;

describe('подготовка на складе', () => {
  it('оценка 4 → 4.5 (и истинная), цена растёт по множителю; деньги списаны и вошли в стоимость машины', () => {
    const s = world(car());
    const q = repairQuote(s, car(), 'grade')!;
    const expectedMarket = Math.round((1_000_000 * gm['4.5']!) / gm['4']!);
    expect(q.cost).toBe(Math.round((expectedMarket - 1_000_000) * balance.repair.grade.costShare + balance.repair.grade.flat));
    const r = start(s, 'grade');
    const busy = r.state.garage[0]!;
    expect(r.state.money).toBe(s.money - q.cost);
    expect(busy.cost).toBe(1_000_000 + q.cost);
    expect(busy.repair).toEqual({ kind: 'grade', untilMs: q.ms });
    // В ремонте: отправить нельзя, второй ремонт — нельзя.
    expect(applyAction(r.state, { type: 'ship.dispatch', carId: 'r1', countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state).toBe(r.state);
    expect(repairBlock(r.state, busy, 'grade')).toBe('busy');
    expect(tickAll(at(r.state, q.ms - 1)).state.garage[0]!.repair).toBeDefined();
    const done = tickAll(at(r.state, q.ms));
    const fixed = done.state.garage[0]!;
    expect(fixed.repair).toBeUndefined();
    expect(fixed.lot).toMatchObject({ grade: '4.5', marketPrice: expectedMarket, hidden: { trueGrade: '4.5' } });
    expect(done.events).toContainEqual({ type: 'car.repaired', carId: 'r1', kind: 'grade' });
  });
  it('скрытый дефект оценки сохраняется: заявлено 4, истинно 3.5 → станет 4.5 и 4', () => {
    const c = car({ lot: { ...lot, hidden: { ...lot.hidden, trueGrade: '3.5' } } });
    const r = start(world(c), 'grade');
    const fixed = tickAll(at(r.state, DAY_MS * 5)).state.garage[0]!;
    expect(fixed.lot.grade).toBe('4.5');
    expect(fixed.lot.hidden.trueGrade).toBe('4');
  });
  it('нельзя: оценка уже от 4.5 или ниже минимальной (R), машина не на складе, не хватает денег', () => {
    expect(repairBlock(world(car()), car({ lot: { ...lot, grade: '4.5' } }), 'grade')).toBe('grade');
    expect(repairBlock(world(car()), car({ lot: { ...lot, grade: 'R' } }), 'grade')).toBe('grade');
    expect(repairBlock(world(car()), car({ status: 'shipping', shipment }), 'grade')).toBe('place');
    expect(repairBlock(world(car(), { money: 0 }), car(), 'grade')).toBe('funds');
  });
});

describe('ремонт повреждения после доставки', () => {
  it('доля потерянной цены; после ремонта повреждения нет; на складе в Японии — нельзя', () => {
    const c = car({ status: 'arrived', shipment, damage: 0.2 });
    const s = world(c);
    const q = repairQuote(s, c, 'damage')!;
    expect(q.cost).toBe(Math.round(1_000_000 * 0.2 * balance.repair.damage.costShare));
    const r = start(s, 'damage');
    // В ремонте продать нельзя.
    expect(applyAction(r.state, { type: 'sale.open', carId: 'r1', dealerId: 'dealer_vadim' }).state).toBe(r.state);
    expect(tickAll(at(r.state, q.ms)).state.garage[0]!.damage).toBe(0);
    expect(repairBlock(s, car({ damage: 0.2 }), 'damage')).toBe('place');
    expect(repairBlock(s, car({ status: 'arrived', shipment }), 'damage')).toBe('intact');
  });
});

describe('механик', () => {
  it('ремонт с механиком дешевле и быстрее', () => {
    const s = world(car(), { rank: 2 });
    const hired = applyAction(s, { type: 'staff.hire', roleId: 'mechanic' }).state;
    const plain = repairQuote(s, car(), 'grade')!;
    const withMechanic = repairQuote(hired, car(), 'grade')!;
    expect(withMechanic.cost).toBeLessThan(plain.cost);
    expect(withMechanic.ms).toBeLessThan(plain.ms);
  });
});
