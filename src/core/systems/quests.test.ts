import { describe, it, expect } from 'vitest';
import { balance, quests } from '../../data';
import { applyAction, tickAll } from '../game';
import type { GameEvent } from '../events';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { questsSystem } from './quests';
import { daySummary } from '../ledger';

const DAY = balance.dayLengthMinutes * 60_000;
const fresh = (over: Partial<GameState> = {}): GameState => ({
  ...createInitialState('q', 0), money: 1_000_000,
  sales: { offers: {}, journal: [], stats: { deals: 1, profit: 0 } }, ...over,
});
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
const withQuest = (s: GameState, id: string, progress = 0): GameState => ({ ...s, quests: { day: 0, active: [{ id, progress, done: false }] } });
const events = (s: GameState, ev: GameEvent[]) => questsSystem(s, { type: 'quest.events', events: ev });
const won = (n = 1): GameEvent[] => Array.from({ length: n }, (_, i) => ({ type: 'lot.won', lotId: `l${i}`, modelId: 'm', price: 1 }));
const sold = (profit: number): GameEvent => ({ type: 'car.sold', carId: 'c', dealerId: 'dealer_vadim', price: 1, profit });
const q = (id: string) => quests.find((x) => x.id === id)!;

describe('набор заданий', () => {
  it('до первой сделки заданий нет, состояние не меняется', () => {
    const s = createInitialState('q', 0);
    expect(tickAll(at(s, 5 * DAY)).state.quests).toEqual(s.quests);
  });
  it('новый день — набор из perDay разных заданий; от сида и дня; тот же день не меняет', () => {
    const a = tickAll(at(fresh(), 3 * DAY)).state;
    expect(a.quests.day).toBe(3);
    expect(a.quests.active).toHaveLength(balance.quests.perDay);
    expect(new Set(a.quests.active.map((x) => x.id)).size).toBe(balance.quests.perDay);
    expect(tickAll(at(fresh(), 3 * DAY)).state.quests).toEqual(a.quests);
    expect(tickAll(a).state).toBe(a);
    expect(tickAll(at(a, 4 * DAY)).state.quests.day).toBe(4);
  });
  it('задания с невыполненным условием не выпадают (заказ — со 2-го ранга)', () => {
    for (let d = 0; d < 40; d++) expect(tickAll(at(fresh({ seed: `s${d}` }), d * DAY)).state.quests.active.map((x) => x.id)).not.toContain('fill_order');
    const ids = new Set<string>();
    for (let d = 0; d < 40; d++) tickAll(at(fresh({ seed: `s${d}`, rank: 2 }), d * DAY)).state.quests.active.forEach((x) => ids.add(x.id));
    expect(ids).toContain('fill_order');
  });
});

describe('прогресс и награда', () => {
  it('события засчитываются; цель не превышается; награда один раз: деньги, книга учёта, quest.done', () => {
    const goal = q('win_two_lots');
    const s0 = withQuest(fresh(), 'win_two_lots');
    const mid = events(s0, won(1)).state;
    expect(mid.quests.active[0]).toMatchObject({ progress: 1, done: false });
    expect(mid.money).toBe(s0.money);
    const r = events(mid, won(3));
    expect(r.state.quests.active[0]).toMatchObject({ progress: goal.goal, done: true });
    expect(r.state.money).toBe(s0.money + goal.reward.money);
    expect(daySummary(r.state.ledger, 0).revenue).toBe(goal.reward.money);
    expect(r.events).toContainEqual({ type: 'quest.done', questId: 'win_two_lots', money: goal.reward.money, xp: goal.reward.xp });
    expect(events(r.state, won(2)).state).toBe(r.state); // выполненное не награждается снова
  });
  it('«с прибылью» считает только прибыльные продажи', () => {
    const s = withQuest(fresh(), 'profit_two');
    const r = events(events(s, [sold(-5)]).state, [sold(10)]);
    expect(r.state.quests.active[0]!.progress).toBe(1);
  });
  it('чужие события не двигают прогресс', () => {
    const s = withQuest(fresh(), 'sell_one');
    expect(events(s, won(2)).state).toBe(s);
  });
  it('устаревший набор (вчерашний день) события не засчитывает; новый набор создаёт только тик', () => {
    const s = at(withQuest(fresh(), 'sell_one'), DAY);
    expect(events(s, [sold(1)]).state).toBe(s);
    const ticked = tickAll(s).state;
    expect(ticked.quests.day).toBe(1);
  });
  it('через роутер: настоящая продажа двигает задание; награда — деньги и опыт сверх обычных', () => {
    const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 900_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null }, id: 'c1' });
    const car = {
      id: 'c1', lot, price: 1, cost: 500_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived' as const,
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 50_000, insured: false },
    };
    const base = withQuest(fresh({ garage: [car] }), 'sell_one');
    const plain = applyAction(applyAction(fresh({ garage: [car] }), { type: 'sale.open', carId: 'c1', dealerId: 'dealer_vadim' }).state, { type: 'sale.accept', carId: 'c1' });
    const r = applyAction(applyAction(base, { type: 'sale.open', carId: 'c1', dealerId: 'dealer_vadim' }).state, { type: 'sale.accept', carId: 'c1' });
    const reward = q('sell_one').reward;
    expect(r.state.quests.active[0]!.done).toBe(true);
    expect(r.state.money - plain.state.money).toBe(reward.money);
    expect(r.state.xp - plain.state.xp).toBe(reward.xp);
  });
});
