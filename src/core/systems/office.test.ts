import { describe, expect, it } from 'vitest';
import { balance, furnitureById, offices } from '../../data';
import { statMod } from '../effects';
import { daySummary } from '../ledger';
import { applyAction, tickAll } from '../game';
import { officeSeats } from '../office/info';
import { meetsRequires } from '../requires';
import { createInitialState, type GameState } from '../state';
import { buyBlock, upgradeBlock } from './office';
import { hireBlock } from './staff';

const DAY = balance.dayLengthMinutes * 60_000;
const [desk, room, floor, building] = offices as [(typeof offices)[0], (typeof offices)[0], (typeof offices)[0], (typeof offices)[0]];
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...{ ...createInitialState('office', 0), rank: 3, events: { active: [], generatedThroughDay: 100_000 }, rivals: { stats: {}, day: 100_000, recent: [] } }, money: 100_000_000, ...over });
const act = (s: GameState, a: Parameters<typeof applyAction>[1]) => applyAction(s, a);
const atDay = (s: GameState, day: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: day * DAY } });
/** Состояние в день N, где курсы уже пересчитаны: пустой тик действительно ничего не меняет. */
const idleAtDay = (day: number): GameState => ({ ...atDay(fresh(), day), fx: { ...fresh().fx, paidThroughDay: day } });
const at2 = () => act(fresh(), { type: 'office.upgrade' }).state;

describe('переезд', () => {
  it('списывает цену, поднимает уровень, пишет в книгу учёта', () => {
    const r = act(fresh(), { type: 'office.upgrade' });
    expect(r.state.office.level).toBe(2);
    expect(r.state.money).toBe(100_000_000 - room.upgradeCost);
    expect(daySummary(r.state.ledger, 0).office).toBe(room.upgradeCost);
    expect(r.events).toContainEqual({ type: 'office.changed', level: 2 });
    expect(officeSeats(r.state)).toBe(room.seats);
  });
  it('нельзя: нет денег; закрыто условием; уже последний уровень', () => {
    expect(upgradeBlock(fresh({ money: room.upgradeCost - 1 }))).toBe('funds');
    let s = fresh();
    for (let i = 1; i < offices.length - 1; i++) s = act(s, { type: 'office.upgrade' }).state;
    expect(s.office.level).toBe(floor.level);
    expect(upgradeBlock(s)).toBe('locked'); // здание требует ранг 5
    expect(act(s, { type: 'office.upgrade' }).state).toBe(s);
    const top = fresh({ rank: 5, office: { level: building.level, furniture: [], paidThroughDay: -1 } });
    expect(upgradeBlock(top)).toBe('max');
  });
  it('с рангом 5 здание открывается', () => {
    let s = fresh({ rank: 5 });
    for (let i = 1; i < offices.length; i++) s = act(s, { type: 'office.upgrade' }).state;
    expect(s.office.level).toBe(building.level);
  });
});

describe('места и условия данных', () => {
  it('число мест штата зависит от уровня офиса', () => {
    const fill = (s0: GameState) => {
      let s = s0;
      while (!hireBlock(s, 'translator')) s = act(s, { type: 'staff.hire', roleId: 'translator' }).state;
      return s;
    };
    expect(fill(fresh()).staff.hired).toHaveLength(desk.seats);
    expect(fill(at2()).staff.hired).toHaveLength(room.seats);
  });
  it('officeLevel в requires берётся из состояния', () => {
    expect(meetsRequires(fresh(), { officeLevel: 2 })).toBe(false);
    expect(meetsRequires(at2(), { officeLevel: 2 })).toBe(true);
  });
});

describe('мебель', () => {
  it('покупка: списание, эффект через effects.ts; продажа возвращает долю', () => {
    const f = furnitureById.get('phone_line')!;
    expect(statMod(fresh(), 'negotiationChance')).toBe(1);
    const bought = act(fresh(), { type: 'office.buy', furnitureId: f.id });
    expect(bought.state.money).toBe(100_000_000 - f.cost);
    expect(statMod(bought.state, 'negotiationChance')).toBeCloseTo(1.05);
    const sold = act(bought.state, { type: 'office.sell', furnitureId: f.id });
    expect(sold.state.money).toBe(100_000_000 - f.cost + Math.round(f.cost * balance.office.refundShare));
    expect(statMod(sold.state, 'negotiationChance')).toBe(1);
    expect(daySummary(sold.state.ledger, 0).office).toBe(f.cost - Math.round(f.cost * balance.office.refundShare));
  });
  it('нельзя: нет денег, уже куплено, слоты кончились, закрыто уровнем, неизвестная', () => {
    expect(buyBlock(fresh({ money: 1 }), 'phone_line')).toBe('funds');
    const s = act(fresh(), { type: 'office.buy', furnitureId: 'phone_line' }).state;
    expect(buyBlock(s, 'phone_line')).toBe('owned');
    expect(buyBlock(s, 'coffee_machine')).toBe('slots'); // на «столе» один слот
    expect(buyBlock(fresh(), 'second_monitor')).toBe('locked'); // нужен офис 2-го уровня
    expect(buyBlock(fresh(), 'nope')).toBe('unknown');
    expect(act(s, { type: 'office.buy', furnitureId: 'phone_line' }).state).toBe(s);
    expect(act(s, { type: 'office.sell', furnitureId: 'coffee_machine' }).state).toBe(s);
  });
});

describe('аренда', () => {
  it('бесплатный уровень: тик ничего не меняет', () => {
    const s = idleAtDay(10);
    expect(tickAll(s).state).toBe(s);
  });
  it('платится в начале каждого дня, офлайн — за все пропущенные', () => {
    const s = at2();
    const next = tickAll(atDay(s, 3)).state;
    expect(next.money).toBe(s.money - 3 * room.rentPerDay);
    for (const d of [1, 2, 3]) expect(daySummary(next.ledger, d).office, `day ${d}`).toBe(room.rentPerDay);
    expect(tickAll(atDay(next, 3)).state.money).toBe(next.money); // повторный тик в тот же день
  });
  it('в день переезда за него аренду не берут', () => {
    const s = at2();
    expect(tickAll({ ...s, clock: { ...s.clock, gameMs: DAY / 2 } }).state.money).toBe(s.money);
  });
  it('нет денег — офис понижается, лишняя мебель и сотрудники уходят', () => {
    let s = at2();
    s = act(s, { type: 'office.buy', furnitureId: 'phone_line' }).state;
    s = act(s, { type: 'office.buy', furnitureId: 'coffee_machine' }).state;
    for (let i = 0; i < 3; i++) s = act(s, { type: 'staff.hire', roleId: 'translator' }).state;
    expect(s.staff.hired).toHaveLength(3);
    // зарплата за этот день уже выплачена, чтобы проверить только понижение офиса
    const poor = { ...s, money: room.rentPerDay - 1, staff: { ...s.staff, paidThroughDay: 1 } };
    const r = tickAll(atDay(poor, 1));
    expect(r.state.office.level).toBe(1);
    expect(r.state.office.furniture).toEqual(['phone_line']); // один слот на «столе»
    expect(r.state.staff.hired).toHaveLength(desk.seats);
    expect(r.events).toContainEqual({ type: 'office.changed', level: 1 });
    expect(r.events.filter((e) => e.type === 'staff.left' && e.reason === 'office')).toHaveLength(1);
    expect(r.state.money).toBe(poor.money); // аренду за этот день не взяли
  });
  it('детерминирован', () => {
    const play = () => tickAll(atDay(at2(), 5)).state;
    expect(play()).toEqual(play());
  });
});
