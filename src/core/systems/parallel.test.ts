import { describe, expect, it } from 'vitest';
import { availableMoney, bidStatus, purchaseCost, sessionFor } from '../bidding/cost';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { act, at, BUSY, costsAt, hall, mkLot, QUIET } from '../testing/bidKit';

const A = mkLot({ ...QUIET, id: 'p-0-1', number: 1, seconds: 60 });
const B = mkLot({ ...QUIET, id: 'p-0-2', number: 2, seconds: 90 });
/** With `limit` the lot is run by the bidder (auto-bids), without — by the player by hand. */
const start = (s: GameState, lot: Lot, limit?: number) => act(s, { type: 'bid.start', lot, hall, limit, by: limit === undefined ? 'player' : 'bidder' }).state;
const place = (s: GameState, lot: Lot) => act(s, { type: 'bid.place', lotId: lot.id }).state;
const both = (money?: number) => {
  const s = createInitialState('par', 0);
  return start(start(money === undefined ? s : { ...s, money }, A), B);
};
/** Ticks every dt to `until`, collecting events. */
function run(s0: GameState, dt: number, until: number) {
  let s = s0;
  const events: ReturnType<typeof act>['events'] = [];
  for (let now = dt; now <= until; now += dt) {
    const r = act(at(s, now), { type: 'bid.tick' });
    s = r.state;
    events.push(...r.events);
  }
  return { s, events };
}

describe('несколько торгов сразу', () => {
  it('два лота идут параллельно, каждый закрывается в своё время; покупки — по времени окончания', () => {
    let s = place(place(both(), B), A);
    s = run(s, 1000, 200_000).s;
    expect(s.bidding.sessions).toEqual([]);
    expect(s.bidding.results[A.id]).toMatchObject({ status: 'won', by: 'player', endedAtMs: 60_000 });
    expect(s.bidding.results[B.id]).toMatchObject({ status: 'won', endedAtMs: 90_000 });
    expect(s.purchases.map((p) => p.lot.id)).toEqual([A.id, B.id]);
  });

  it('итог не зависит от частоты тиков, даже когда лоты кончаются в одном тике', () => {
    const s = start(start(createInitialState('par', 0), mkLot({ ...BUSY, id: 'p-0-1' }), 900_000), mkLot({ ...BUSY, id: 'p-0-2', seconds: 75 }), 900_000);
    const fine = run(s, 100, 300_000);
    const coarse = run(s, 300_000, 300_000);
    expect(coarse.s.bidding.results).toEqual(fine.s.bidding.results);
    expect(coarse.s.purchases).toEqual(fine.s.purchases);
    expect(coarse.events).toEqual(fine.events);
  });

  it('деньги считаются по всем лотам: лидирующая ставка в одном держит деньги для другого', () => {
    const cost = purchaseCost(QUIET.startPrice, costsAt(1));
    let s = place(both(cost + 1000), A); // хватает ровно на одну машину
    expect(availableMoney(s)).toBe(1000);
    expect(availableMoney(s, A.id)).toBe(cost + 1000); // своя ставка не мешает перебить себя же
    expect(bidStatus(s, B.id).blocked).toBe('funds');
    expect(place(s, B)).toBe(s);
    s = act(s, { type: 'bid.drop', lotId: A.id }).state; // бросил, но лидирует — деньги всё равно держатся
    expect(bidStatus(s, B.id).blocked).toBe('funds');
  });

  it('автоставки биддера в двух лотах не обещают больше, чем есть денег', () => {
    const cost = purchaseCost(BUSY.startPrice, costsAt(1));
    let s = createInitialState('par', 0);
    s = { ...s, money: Math.round(cost * 1.5) };
    s = start(start(s, mkLot({ ...BUSY, id: 'p-0-1' }), 900_000), mkLot({ ...BUSY, id: 'p-0-2' }), 900_000);
    for (let now = 100; s.bidding.sessions.length > 0 && now < 600_000; now += 100) {
      s = act(at(s, now), { type: 'bid.tick' }).state;
      expect(availableMoney(s)).toBeGreaterThanOrEqual(0);
    }
    expect(s.purchases.reduce((sum, p) => sum + p.cost, 0)).toBeLessThanOrEqual(s.money);
  });
});

describe('бросить лот', () => {
  it('не лидер: ставки закрыты, биддер отозван, торги доигрываются без игрока', () => {
    const lot = mkLot({ ...BUSY, id: 'p-0-1' });
    let s = start(createInitialState('par', 0), lot, 2_000_000);
    s = act(at(s, 100), { type: 'bid.drop', lotId: lot.id }).state;
    const sess = sessionFor(s, lot.id)!;
    expect(sess).toMatchObject({ dropped: true, autoBid: null });
    expect(bidStatus(s, lot.id).blocked).toBe('dropped');
    s = run(s, 500, 400_000).s;
    expect(s.bidding.results[lot.id]!.leader).not.toBe('player');
    expect(s.purchases).toEqual([]);
  });

  it('лидер бросил — его ставка в силе: никто не перебил, лот его', () => {
    let s = place(start(createInitialState('par', 0), A), A);
    s = act(at(s, 1000), { type: 'bid.drop', lotId: A.id }).state;
    s = run(s, 1000, 100_000).s;
    expect(s.bidding.results[A.id]).toMatchObject({ status: 'won', leader: 'player' });
  });

  it('бросить можно только идущие торги и один раз', () => {
    const s = start(createInitialState('par', 0), A);
    expect(act(s, { type: 'bid.drop', lotId: 'zzz' }).state).toBe(s);
    const dropped = act(s, { type: 'bid.drop', lotId: A.id }).state;
    expect(act(dropped, { type: 'bid.drop', lotId: A.id }).state).toBe(dropped);
  });

  it('в брошенный лот можно вернуться, пока торги идут: снова ставит руками (биддер не возвращается)', () => {
    const lot = mkLot({ ...BUSY, id: 'p-0-1' });
    let s = start(createInitialState('par', 0), lot, 2_000_000);
    s = act(at(s, 100), { type: 'bid.drop', lotId: lot.id }).state;
    const back = act(s, { type: 'bid.rejoin', lotId: lot.id }).state;
    expect(sessionFor(back, lot.id)).toMatchObject({ dropped: false, autoBid: null });
    expect(bidStatus(back, lot.id).blocked).not.toBe('dropped');
    expect(act(back, { type: 'bid.rejoin', lotId: lot.id }).state).toBe(back); // не брошен — нечего возвращать
    expect(act(s, { type: 'bid.rejoin', lotId: 'zzz' }).state).toBe(s);
    const over = run(s, 500, 400_000).s; // торги кончились — возвращаться некуда
    expect(act(over, { type: 'bid.rejoin', lotId: lot.id }).state).toBe(over);
  });
});
