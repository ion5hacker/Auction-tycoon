import { describe, it, expect } from 'vitest';
import { ranks } from '../../data';
import { applyAction } from '../game';
import { createInitialState, type GameState } from '../state';
import { meetsRequires } from '../requires';
import { rankFor } from './rank';
import { progressionSystem } from '../systems/progression';

const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('rank', 0), ...over });
const withDeals = (s: GameState, deals: number): GameState => ({ ...s, sales: { ...s.sales, stats: { ...s.sales.stats, deals } } });
const ping = (s: GameState) => progressionSystem(s, { type: 'progress.events', events: [{ type: 'money.changed', delta: 0 }] });
const lawyer = { id: 'l1', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null};

describe('ранги из данных', () => {
  it('ранги идут 1..N, у первого условий нет', () => {
    expect(ranks[0]!.requires).toEqual({});
    expect(rankFor(fresh())).toBe(1);
  });
  it('условия «сделки» и «страны»', () => {
    expect(meetsRequires(withDeals(fresh(), 5), { deals: 5 })).toBe(true);
    expect(meetsRequires(withDeals(fresh(), 4), { deals: 5 })).toBe(false);
    expect(meetsRequires(fresh(), { countries: 1 })).toBe(true); // Россия
    expect(meetsRequires(fresh(), { countries: 2 })).toBe(false);
    expect(meetsRequires({ ...fresh({ rank: 3 }), staff: { hired: [lawyer], hiredTotal: 1, paidThroughDay: 0, load: { day: -1, lots: 0, overdue: 0 } } }, { countries: 3 })).toBe(true);
  });
  it('5 сделок — ранг 2; ранг 3 ещё и по деньгам', () => {
    const s5 = withDeals(fresh(), 5);
    expect(rankFor(s5)).toBe(2);
    const r3 = ranks[2]!.requires;
    expect(rankFor({ ...withDeals(fresh(), r3.deals!), money: r3.money! - 1 })).toBe(2);
    expect(rankFor({ ...withDeals(fresh(), r3.deals!), money: r3.money! })).toBe(3);
  });
  it('ранг не перепрыгивает: без условий ранга 2 ранг 3 недоступен', () => {
    const r3 = ranks[2]!.requires;
    expect(rankFor({ ...withDeals(fresh(), 1), money: r3.money! + 1 })).toBe(1);
  });
  it('любое событие поднимает ранг и сообщает rank.up; без изменений — то же состояние', () => {
    const r = ping(withDeals(fresh(), 15));
    expect(r.state.rank).toBe(3);
    expect(r.events).toEqual([{ type: 'rank.up', rank: 2 }, { type: 'rank.up', rank: 3 }]);
    expect(ping(fresh()).state.xp).toBe(0);
    expect(ping(r.state).events).toEqual([]);
  });
  it('ранг не падает, даже если условия перестали выполняться', () => {
    const s = fresh({ rank: 3 });
    expect(rankFor(s)).toBe(3);
    expect(ping(s).state.rank).toBe(3);
  });
  it('продажа через роутер поднимает ранг: пятая сделка → ранг 2', () => {
    const s = withDeals(fresh(), 4);
    const r = applyAction(s, { type: 'sale.tick' }); // нет событий — ранг не трогается
    expect(r.state.rank).toBe(1);
    const sold = progressionSystem(withDeals(s, 5), { type: 'progress.events', events: [{ type: 'car.sold', carId: 'x', dealerId: 'dealer_vadim', price: 1, profit: 1 }] });
    expect(sold.state.rank).toBe(2);
  });
  it('после ранга 4 открывается заказ по лоту (условие из данных)', async () => {
    const { balance } = await import('../../data');
    expect(balance.orders.lot.requires.rank).toBe(4);
  });
});
