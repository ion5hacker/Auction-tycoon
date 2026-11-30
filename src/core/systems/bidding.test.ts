import { describe, it, expect } from 'vitest';
import { auctions, balance } from '../../data';
import { availableMoney, bidStatus, costParamsFor, purchaseCost } from '../bidding/cost';
import { generateLots } from '../lots/generate';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { gameStateSchema } from '../../schemas/gameState';
import { biddingSystem as run, type BiddingAction } from './bidding';

const hall = auctions[0]!;
const baseLot = generateLots(hall, 0, 'bid-world')[0]!;
/** Лот с управляемой ценой: NPC берут лимиты от marketPrice. */
const mkLot = (o: Partial<Lot> = {}): Lot => ({ ...baseLot, ...o });
const QUIET = { marketPrice: 10_000, startPrice: 200_000, reserve: null } as const; // у NPC лимит < старта: молчат
const BUSY = { marketPrice: 1_000_000, startPrice: 500_000, reserve: null } as const; // NPC торгуются

const act = (s: GameState, a: BiddingAction) => run(s, a);
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
const tickTo = (s: GameState, ms: number) => act(at(s, ms), { type: 'bid.tick' });
const started = (lot: Lot, seed = 'w', money?: number) => {
  const s = createInitialState(seed, 0);
  return act(money === undefined ? s : { ...s, money }, { type: 'bid.start', lot, hall }).state;
};
const session = (s: GameState) => s.bidding.session!;

/** Играет торги до конца с шагом dt; player(now, state) → true, если игрок ставит. */
function play(s0: GameState, dt: number, player: (now: number, s: GameState) => boolean = () => false) {
  let s = s0;
  const events: ReturnType<typeof run>['events'] = [];
  for (let now = 0; s.bidding.session && now < 200_000; now += dt) {
    s = at(s, now);
    if (player(now, s)) {
      const r = act(s, { type: 'bid.place' });
      s = r.state;
      events.push(...r.events);
    }
    const r = act(s, { type: 'bid.tick' });
    s = r.state;
    events.push(...r.events);
  }
  return { s, events };
}

describe('старт торгов', () => {
  it('создаёт сессию: цена = старт, лидера нет, дедлайн по таймеру лота, 3–5 NPC', () => {
    const lot = mkLot(BUSY);
    const s = started(lot);
    expect(session(s)).toMatchObject({ price: lot.startPrice, leader: null, bids: 0, bidStep: hall.bidStep });
    expect(session(s).endsAtMs).toBe(lot.seconds * 1000);
    expect(session(s).npcs.length).toBeGreaterThanOrEqual(balance.bidding.npcCount.min);
    expect(session(s).npcs.length).toBeLessThanOrEqual(balance.bidding.npcCount.max);
  });
  it('вторую сессию, закрытый лот и чужой зал не запускает', () => {
    const s = started(mkLot(BUSY));
    expect(act(s, { type: 'bid.start', lot: mkLot({ ...BUSY, id: 'other' }), hall }).state).toBe(s);
    const closed = play(started(mkLot(QUIET)), 1000).s;
    expect(act(closed, { type: 'bid.start', lot: mkLot(QUIET), hall }).state).toBe(closed);
    const fresh = createInitialState('w', 0);
    expect(act(fresh, { type: 'bid.start', lot: mkLot({ hallId: 'zzz' }), hall }).state).toBe(fresh);
  });
  it('мусорное действие и tick без сессии ничего не меняют', () => {
    const s = createInitialState('w', 0);
    expect(run(s, null as never).state).toBe(s);
    expect(run(s, { type: 'bid.tick' }).state).toBe(s);
    expect(run(s, { type: 'bid.place' }).state).toBe(s);
  });
  it('tick без событий не создаёт новое состояние', () => {
    const s = started(mkLot(QUIET));
    const s2 = at(s, 100);
    expect(act(s2, { type: 'bid.tick' }).state).toBe(s2);
  });
});

describe('ставки игрока', () => {
  it('первая ставка — стартовая цена, дальше нельзя перебивать самого себя', () => {
    let s = started(mkLot(QUIET));
    expect(bidStatus(s)).toEqual({ amount: 200_000, blocked: null });
    s = act(at(s, 1000), { type: 'bid.place' }).state;
    expect(session(s)).toMatchObject({ price: 200_000, leader: 'player', bids: 1 });
    expect(bidStatus(s).blocked).toBe('leading');
    expect(act(s, { type: 'bid.place' }).state).toBe(s);
  });
  it('каждая ставка продлевает таймер минимум до «сейчас + сброс»', () => {
    const lot = mkLot({ ...QUIET, seconds: 10 });
    let s = at(started(lot), 9000); // осталась 1 секунда
    s = act(s, { type: 'bid.place' }).state;
    expect(session(s).endsAtMs).toBe(9000 + hall.timerResetSeconds * 1000);
    // ранняя ставка дедлайн не сокращает
    const early = act(at(started(lot), 1000), { type: 'bid.place' }).state;
    expect(session(early).endsAtMs).toBe(10_000);
  });
  it('после дедлайна ставка невозможна, а лот закрывается', () => {
    const s = started(mkLot(QUIET));
    const r = act(at(s, session(s).endsAtMs), { type: 'bid.place' });
    expect(r.state.bidding.session).toBeNull();
    expect(r.state.bidding.results[baseLot.id]!.status).toBe('unsold');
  });
});

describe('исходы лота', () => {
  it('без ставок — не продан, покупки нет', () => {
    const { s, events } = play(started(mkLot(QUIET)), 500);
    expect(s.bidding.results[baseLot.id]).toMatchObject({ status: 'unsold', price: 0, leader: null });
    expect(s.purchases).toEqual([]);
    expect(events).toEqual([{ type: 'lot.closed', lotId: baseLot.id, status: 'unsold' }]);
  });
  it('игрок лидирует, резерва нет — победа, покупка с полной стоимостью, события', () => {
    const { s, events } = play(started(mkLot(QUIET)), 500, (now) => now === 1000);
    expect(s.bidding.results[baseLot.id]).toMatchObject({ status: 'won', price: 200_000, leader: 'player' });
    expect(s.purchases).toHaveLength(1);
    expect(s.purchases[0]).toMatchObject({ price: 200_000, paid: false, cost: purchaseCost(200_000, costParamsFor(hall, 1)) });
    expect(events.map((e) => e.type)).toEqual(['lot.closed', 'lot.won']);
    expect(s.money).toBe(createInitialState('w', 0).money); // списание — задача оплаты
  });
  it('цена ниже резерва — «резерв не достигнут», машины нет', () => {
    const lot = mkLot({ ...QUIET, reserve: 400_000 });
    const { s } = play(started(lot), 500, (now) => now === 1000);
    expect(s.bidding.results[lot.id]).toMatchObject({ status: 'reserve_not_met', price: 200_000, leader: 'player' });
    expect(s.purchases).toEqual([]);
  });
  it('игрок не ставил, NPC торгуются — лот ушёл другому', () => {
    const { s } = play(started(mkLot(BUSY)), 250);
    const r = s.bidding.results[baseLot.id]!;
    expect(r.status).toBe('lost');
    expect(r.leader).toMatch(/^npc\d$/);
    expect(r.price).toBeGreaterThanOrEqual(BUSY.startPrice);
    expect(s.purchases).toEqual([]);
  });
  it('игрок перебивает всех, пока хватает денег, — выигрывает, когда NPC уже не могут перебить', () => {
    const s0 = started(mkLot(BUSY));
    const maxLimit = Math.max(...session(s0).npcs.map((n) => n.limit));
    const { s } = play(s0, 250, (_n, st) => bidStatus(st).blocked === null);
    const r = s.bidding.results[baseLot.id]!;
    expect(r.status).toBe('won');
    expect(r.price + hall.bidStep).toBeGreaterThan(maxLimit); // следующая ставка NPC уже не по карману
    expect(r.price - BUSY.startPrice).toBe(Math.round((r.price - BUSY.startPrice) / hall.bidStep) * hall.bidStep);
  });
});

describe('NPC-покупатели', () => {
  it('никто не ставит выше своего лимита; цена идёт шагами', () => {
    for (let i = 0; i < 25; i++) {
      const s0 = started(mkLot(BUSY), `seed-${i}`);
      const limits = Object.fromEntries(session(s0).npcs.map((n) => [n.id, n.limit]));
      const { s } = play(s0, 400);
      const r = s.bidding.results[baseLot.id]!;
      if (r.leader) {
        expect(r.price, `seed-${i}`).toBeLessThanOrEqual(limits[r.leader]!);
        expect((r.price - BUSY.startPrice) % hall.bidStep).toBe(0);
      }
    }
  });
  it('лимиты NPC лежат около рыночной цены', () => {
    const s0 = started(mkLot(BUSY));
    for (const n of session(s0).npcs) {
      expect(n.limit).toBeGreaterThanOrEqual(BUSY.marketPrice * balance.bidding.limitShare.min - 1);
      expect(n.limit).toBeLessThanOrEqual(BUSY.marketPrice * balance.bidding.limitShare.max + 1);
    }
  });
  it('агрессивные реагируют быстрее осторожных (в среднем)', () => {
    const fast: number[] = [];
    const slow: number[] = [];
    for (let i = 0; i < 60; i++) {
      for (const n of session(started(mkLot(BUSY), `r-${i}`)).npcs) {
        if (n.nextBidAt !== null) (n.aggression > 0.5 ? fast : slow).push(n.nextBidAt);
      }
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(fast)).toBeLessThan(avg(slow));
  });
});

describe('воспроизводимость и сохранение', () => {
  const scripted = (now: number) => now === 2000;
  it('результат не зависит от частоты тиков', () => {
    const results = [100, 250, 1000].map((dt) => play(started(mkLot(BUSY), 'det'), dt, scripted).s.bidding.results[baseLot.id]);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
  });
  it('один тик «прыжком» через весь лот даёт тот же итог, что покадровая игра', () => {
    const framed = play(started(mkLot(BUSY), 'jump'), 200).s.bidding.results[baseLot.id];
    const jumped = tickTo(started(mkLot(BUSY), 'jump'), 120_000).state.bidding.results[baseLot.id];
    expect(jumped).toEqual(framed);
  });
  it('сессия переживает JSON-сохранение посреди торгов и проходит схему сейва', () => {
    let s = started(mkLot(BUSY), 'save');
    s = tickTo(s, 3000).state;
    expect(session(s)).toBeDefined();
    const copy = JSON.parse(JSON.stringify(s)) as GameState;
    expect(gameStateSchema.safeParse(copy).success).toBe(true);
    expect(play(copy, 250).s.bidding.results[baseLot.id]).toEqual(play(s, 250).s.bidding.results[baseLot.id]);
  });
  it('системы не мутируют входное состояние', () => {
    const s = started(mkLot(BUSY));
    const snap = structuredClone(s);
    tickTo(s, 5000);
    act(at(s, 2000), { type: 'bid.place' });
    expect(s).toEqual(snap);
  });
});

describe('деньги', () => {
  it('purchaseCost: ставка + сбор + рисайкл + комиссия посредника (ранг < 3)', () => {
    // 1 000 000 + 30 000 + 1% (10 000) + 10 000 + 5% (50 000)
    expect(purchaseCost(1_000_000, costParamsFor(hall, 1))).toBe(1_100_000);
    expect(purchaseCost(1_000_000, costParamsFor(hall, 3))).toBe(1_050_000); // своя аккредитация
  });
  it('ставка блокируется, если с полным сбором не хватает денег', () => {
    const s = started(mkLot(QUIET), 'w', 250_000); // старт 200k, с комиссиями > 250k
    expect(bidStatus(s)).toEqual({ amount: 200_000, blocked: 'funds' });
    expect(act(at(s, 1000), { type: 'bid.place' }).state).toEqual(at(s, 1000));
  });
  it('неоплаченные покупки уменьшают доступные деньги', () => {
    const won = play(started(mkLot(QUIET)), 500, (now) => now === 1000).s;
    expect(availableMoney(won)).toBe(won.money - won.purchases[0]!.cost);
  });
});
