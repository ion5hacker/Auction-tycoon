import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { resultsHorizonDay } from '../bidding/results';
import type { LotResult } from '../bidding/types';
import { applyAction, tickAll } from '../game';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { at, hall, mkLot, QUIET } from '../testing/bidKit';

const DAY = balance.dayLengthMinutes * 60_000;
const res = (endedAtMs: number, o: Partial<LotResult> = {}): LotResult => ({ status: 'lost', by: 'player', price: 300_000, leader: 'npc-1', endedAtMs, ...o });
const world = (results: Record<string, LotResult>, gameMs: number): GameState => {
  const s = createInitialState('prune', 0);
  return { ...s, rank: 3, clock: { ...s.clock, gameMs }, bidding: { ...s.bidding, results } };
};
const lotN = (n: number, o: Partial<Lot> = {}): Lot => mkLot({ ...QUIET, id: `t-0-${n}`, number: n, seconds: 60, ...o });
const withBidder = (s: GameState) => applyAction(s, { type: 'staff.hire', roleId: 'bidder' }).state;

describe('итоги торгов не копятся', () => {
  it('на тике остаются только итоги сегодняшнего и вчерашнего дня', () => {
    const s = world({ old: res(DAY - 1), yesterday: res(DAY * 2 + 5), today: res(DAY * 3 + 5) }, DAY * 3 + 10);
    expect(Object.keys(tickAll(s).state.bidding.results).sort()).toEqual(['today', 'yesterday']);
  });

  it('открытые переговоры не теряются, даже если лот закончился раньше', () => {
    const lot = mkLot({ id: 'neg' });
    const negotiation = { lot, bidStep: 25_000, costs: { flat: 0, rate: 0, recycle: 0, commission: 0 }, roundsLeft: 3, counter: null, expiresAtMs: DAY * 3, rng: 1 };
    const s = world({ neg: res(DAY - 1, { status: 'unsold', price: 0, leader: null, negotiation }) }, DAY * 2 + 10);
    expect(tickAll(s).state.bidding.results.neg).toBeDefined();
    expect(tickAll(at(s, DAY * 3 + 1)).state.bidding.results.neg).toBeUndefined();
  });

  it('убирать нечего — состояние торгов то же самое (без лишних перерисовок)', () => {
    const s = world({ today: res(5) }, 10);
    expect(tickAll(s).state.bidding).toBe(s.bidding);
  });

  it('офлайн-догон: поручения прошлых дней идут подряд, их итоги видны сразу после догона и уходят на следующем тике', () => {
    let s = withBidder(world({}, 0));
    for (const n of [1, 2, 3]) s = applyAction(s, { type: 'bidder.place', lot: lotN(n, { seconds: 90 }), limit: 250_000 }).state;
    const r = tickAll(at(s, DAY * 3 + 5)).state;
    expect(Object.values(r.bidding.results).map((x) => x.endedAtMs)).toEqual([90_000, 180_000, 270_000]);
    expect(tickAll(at(r, DAY * 3 + 6)).state.bidding.results).toEqual({});
  });

  it('пока в очереди есть поручение на старый день, итоги этого дня не убираются', () => {
    const s = { ...world({ early: res(30_000) }, DAY * 3), bidder: { orders: [{ lot: lotN(1), limit: 250_000, placedAtMs: 0 }] } };
    expect(resultsHorizonDay(s)).toBe(0);
    expect(tickAll(s).state.bidding.results.early).toBeDefined();
  });

  it('лот старше вчерашнего дня торговать нельзя: его итог мог быть уже убран', () => {
    const s = world({}, DAY * 3);
    const old = lotN(1, { day: 1 });
    expect(applyAction(s, { type: 'bid.start', lot: old, hall }).state).toBe(s);
    expect(applyAction(s, { type: 'bid.start', lot: lotN(2, { day: 2 }), hall }).state.bidding.sessions[0]?.lot.id).toBe('t-0-2');
  });
});
