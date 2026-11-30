import { describe, it, expect } from 'vitest';
import { auctionById, balance } from '../../data';
import { availableMoney, costParamsFor, purchaseCost } from '../bidding/cost';
import { applyAction, tickAll } from '../game';
import { generateLots, isAuctionDay } from '../lots/generate';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { competitorBids, tenderOutcome } from '../tender/resolve';
import { tenderBlock } from './tender';

const hall = auctionById.get('tender_osaka')!;
const DAY = balance.dayLengthMinutes * 60_000;
const day = [...Array(14).keys()].find((d) => isAuctionDay(hall, d))!;
const lots = generateLots(hall, day, 'tn');
const lot = lots.find((l) => l.reserve === null) ?? lots[0]!;
const atDay = (s: GameState, d: number, frac = 0.3): GameState => ({ ...s, clock: { ...s.clock, gameMs: (d + frac) * DAY } });
const fresh = (over: Partial<GameState> = {}): GameState =>
  atDay({ ...createInitialState('tn', 0), money: 50_000_000, rank: 4, halls: { joined: ['tokyo_central', hall.id] }, events: { active: [], generatedThroughDay: 100_000 }, ...over }, day);
const bid = (s: GameState, amount: number, l: Lot = lot) => applyAction(s, { type: 'tender.bid', lot: l, hall, amount });
const cheap = lot.startPrice;

describe('тендерный зал в данных', () => {
  it('режим tender, закрыт рангом и взносом; обычные залы — live', () => {
    expect(hall.mode).toBe('tender');
    expect(hall.requires.rank).toBe(4);
    expect(hall.membershipFee).toBeGreaterThan(0);
    expect(auctionById.get('tokyo_central')!.mode).toBe('live');
  });
});

describe('подача заявки', () => {
  it('заявка принимается; деньги под неё резервируются; замена не двоится', () => {
    const s0 = fresh();
    const r = bid(s0, cheap);
    expect(r.state.tenders.bids).toHaveLength(1);
    const cost = purchaseCost(cheap, costParamsFor(hall, s0));
    expect(r.state.tenders.bids[0]).toMatchObject({ amount: cheap, cost });
    expect(availableMoney(r.state)).toBe(s0.money - cost);
    expect(r.events).toContainEqual({ type: 'tender.placed', lotId: lot.id, amount: cheap });
    const again = bid(r.state, cheap + hall.bidStep);
    expect(again.state.tenders.bids).toHaveLength(1);
    expect(again.state.tenders.bids[0]!.amount).toBe(cheap + hall.bidStep);
  });
  it('отказы: шаг, ниже старта, не в день торгов, нет членства, нехватка денег, слишком много заявок', () => {
    const s = fresh();
    expect(tenderBlock(s, lot, hall, cheap + 1)).toBe('step');
    expect(tenderBlock(s, lot, hall, cheap - hall.bidStep)).toBe('low');
    expect(tenderBlock(atDay(s, day + 1), lot, hall, cheap)).toBe('day');
    expect(tenderBlock({ ...s, halls: { joined: ['tokyo_central'] } }, lot, hall, cheap)).toBe('not_joined');
    expect(tenderBlock({ ...s, money: 1000 }, lot, hall, cheap)).toBe('funds');
    expect(tenderBlock(s, lot, auctionById.get('tokyo_central'), cheap)).toBe('no_hall');
    let full = s;
    for (let i = 0; i < balance.tender.maxBids; i++) full = bid(full, cheap, mkLot({ ...lot, id: `x${i}`, day })).state;
    expect(full.tenders.bids).toHaveLength(balance.tender.maxBids);
    expect(tenderBlock(full, lot, hall, cheap)).toBe('full');
    expect(bid(s, cheap + 1).state).toBe(s);
  });
  it('отзыв возвращает деньги; живые торги и биддер в тендерном зале не работают', () => {
    const r = bid(fresh(), cheap);
    const back = applyAction(r.state, { type: 'tender.cancel', lotId: lot.id });
    expect(back.state.tenders.bids).toEqual([]);
    expect(availableMoney(back.state)).toBe(r.state.money);
    expect(applyAction(fresh(), { type: 'bid.start', lot, hall }).state.bidding.session).toBeNull();
    const withBidder = applyAction(fresh(), { type: 'staff.hire', roleId: 'bidder' }).state;
    expect(applyAction(withBidder, { type: 'bidder.place', lot, limit: cheap }).state.bidder.orders).toEqual([]);
  });
});

describe('итоги в конце дня', () => {
  it('до конца дня заявка ждёт, после — разбирается один раз', () => {
    const placed = bid(fresh(), cheap).state;
    expect(tickAll(atDay(placed, day, 0.99)).state.tenders.bids).toHaveLength(1);
    const done = tickAll(atDay(placed, day + 1, 0.01));
    expect(done.state.tenders.bids).toEqual([]);
    expect(done.state.bidding.results[lot.id]).toBeDefined();
    expect(tickAll(done.state).events.filter((e) => e.type === 'lot.closed')).toEqual([]);
  });
  it('максимальная заявка выигрывает: покупка по своей цене, событие lot.won, резерв снят', () => {
    const big = Math.ceil((lot.marketPrice * 3) / hall.bidStep) * hall.bidStep;
    const placed = bid(fresh(), big).state;
    const done = tickAll(atDay(placed, day + 1));
    const res = done.state.bidding.results[lot.id]!;
    expect(res).toMatchObject({ status: 'won', price: big, leader: 'player' });
    expect(done.state.purchases.at(-1)).toMatchObject({ price: big, paid: false });
    expect(done.state.purchases.at(-1)!.cost).toBe(placed.tenders.bids[0]!.cost);
    expect(done.events.map((e) => e.type)).toEqual(expect.arrayContaining(['lot.closed', 'lot.won']));
    expect(done.state.tenders.bids).toEqual([]);
  });
  it('минимальная заявка проигрывает конкуренту: лот не куплен, деньги не потрачены', () => {
    for (let i = 0; i < 40; i++) {
      const l = generateLots(hall, day, `lose${i}`)[0]!;
      const s = { ...fresh({ seed: `lose${i}` }) };
      if (!competitorBids(s, l, hall).length) continue;
      const placed = bid(s, l.startPrice, l).state;
      const done = tickAll(atDay(placed, day + 1));
      const res = done.state.bidding.results[l.id]!;
      if (res.status === 'won') continue; // нет конкурентов выше старта
      expect(['lost', 'reserve_not_met']).toContain(res.status);
      expect(done.state.purchases.length).toBe(s.purchases.length);
      expect(done.state.money).toBe(s.money);
      return;
    }
    throw new Error('не нашлось лота с конкурентом');
  });
  it('итог лота детерминирован от (сид, лот); равная цена — выигрывает конкурент; резерв не набран — лот не продан', () => {
    const l = lots[0]!;
    const s = fresh();
    const top = competitorBids(s, l, hall)[0];
    expect(competitorBids(s, l, hall)).toEqual(competitorBids(s, l, hall));
    if (top) {
      expect(tenderOutcome(s, mkLot({ ...l, reserve: null }), top.amount).status).toBe('lost');
      expect(tenderOutcome(s, mkLot({ ...l, reserve: null }), top.amount + hall.bidStep).status).toBe('won');
    }
    const high = mkLot({ ...l, reserve: 10 ** 12 });
    expect(tenderOutcome(s, high, l.startPrice + 100 * hall.bidStep).status).toBe('reserve_not_met');
  });
  it('офлайн: заявка за несколько дней разбирается при догоне', () => {
    const placed = bid(fresh(), cheap).state;
    const done = tickAll(atDay(placed, day + 5));
    expect(done.state.bidding.results[lot.id]).toBeDefined();
    expect(done.state.tenders.bids).toEqual([]);
  });
});
