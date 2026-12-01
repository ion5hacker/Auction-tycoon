import { describe, it, expect } from 'vitest';
import { balance } from '../../data';
import { availableMoney, maxAffordablePrice, purchaseCost } from '../bidding/cost';
import { gameStateSchema } from '../../schemas/gameState';
import { createInitialState, type GameState } from '../state';
import { act, at, baseLot, BUSY, hall, mkLot, play, QUIET, session, started, tickTo } from '../testing/bidKit';

const res = (s: GameState) => s.bidding.results[baseLot.id]!;
const D = balance.bidding.autoBidDelayMs;

describe('лимит биддера (автоставка)', () => {
  it('отвечает через фиксированную задержку после старта', () => {
    const s = started(mkLot(QUIET), 'w', undefined, 400_000);
    expect(session(s).autoBid).toEqual({ limit: 400_000, nextBidAt: D });
    expect(session(tickTo(s, D - 1).state).leader).toBeNull();
    expect(session(tickTo(s, D).state)).toMatchObject({ leader: 'player', price: QUIET.startPrice, bids: 1 });
  });

  it('после своей ставки молчит, пока не перебьют', () => {
    const s = tickTo(started(mkLot(QUIET), 'w', undefined, 400_000), 5_000).state;
    expect(session(s).bids).toBe(1);
    expect(session(s).autoBid!.nextBidAt).toBeNull();
  });

  it('лимит выше возможностей NPC — игрок выигрывает без единого нажатия', () => {
    const s0 = started(mkLot(BUSY), 'w', undefined, 2_000_000);
    const maxNpc = Math.max(...session(s0).npcs.map((n) => n.limit));
    const { s, events } = play(s0, 250);
    expect(res(s).status).toBe('won');
    expect(res(s).price + hall.bidStep).toBeGreaterThan(maxNpc);
    expect(events.map((e) => e.type)).toContain('lot.won');
    expect(s.purchases).toHaveLength(1);
  });

  it('лимит ниже лимитов NPC — автоставка никогда не превышает его, лот уходит другому', () => {
    const limit = 600_000;
    for (let i = 0; i < 12; i++) {
      let s = started(mkLot(BUSY), `lim-${i}`, undefined, limit);
      const npcMax = Math.max(...session(s).npcs.map((n) => n.limit));
      for (let now = 0; s.bidding.sessions[0] && now < 1_000_000; now += 200) {
        s = tickTo(s, now).state;
        const cur = s.bidding.sessions[0];
        if (cur?.leader === 'player') expect(cur.price, `lim-${i}`).toBeLessThanOrEqual(limit);
      }
      if (npcMax > limit + hall.bidStep) expect(res(s).status, `lim-${i}`).toBe('lost');
    }
  });

  it('лимит ограничивается тем, что игрок может оплатить со сборами', () => {
    const s = started(mkLot(BUSY), 'w', 700_000, 5_000_000);
    const cap = maxAffordablePrice(availableMoney(s), session(s).costs);
    expect(session(s).autoBid!.limit).toBe(cap);
    expect(purchaseCost(session(s).autoBid!.limit, session(s).costs)).toBeLessThanOrEqual(700_000);
    // и в победе игрок не уходит в минус относительно бюджета
    const done = play(s, 250).s;
    for (const p of done.purchases) expect(p.cost).toBeLessThanOrEqual(700_000);
  });

  it('лимит ниже стартовой цены не делает ставок', () => {
    const s = started(mkLot(QUIET), 'w', undefined, 100_000);
    expect(session(s).autoBid!.nextBidAt).toBeNull();
    expect(res(play(s, 500).s).status).toBe('unsold');
  });

  it('результат не зависит от частоты тиков и от «прыжка» через весь лот (офлайн)', () => {
    const run = (dt: number) => res(play(started(mkLot(BUSY), 'det', undefined, 900_000), dt).s);
    expect(run(100)).toEqual(run(250));
    expect(run(1000)).toEqual(run(250));
    const offline = tickTo(started(mkLot(BUSY), 'det', undefined, 900_000), 3_600_000).state;
    expect(res(offline)).toEqual(run(250));
  });

  it('сессия с автоставкой переживает JSON-сохранение и проходит схему', () => {
    const s = tickTo(started(mkLot(BUSY), 'save', undefined, 900_000), 3_000).state;
    const copy = JSON.parse(JSON.stringify(s)) as GameState;
    expect(gameStateSchema.safeParse(copy).success).toBe(true);
    expect(res(play(copy, 250).s)).toEqual(res(play(s, 250).s));
  });
});

describe('автоставка — только у биддера', () => {
  it('игрок с лимитом при старте автоставку не получает: ставит руками', () => {
    const s = act(createInitialState('w', 0), { type: 'bid.start', lot: mkLot(QUIET), hall, limit: 400_000 }).state;
    expect(session(s)).toMatchObject({ by: 'player', autoBid: null });
    expect(session(tickTo(s, 5000).state).leader).toBeNull();
  });

  it('ручная ставка игрока не мешает биддеру: после перебивки он отвечает', () => {
    let s = started(mkLot(BUSY), 'mix', undefined, 2_000_000);
    s = at(s, 100);
    s = act(s, { type: 'bid.place', lotId: baseLot.id }).state;
    expect(session(s).leader).toBe('player');
    const { s: end } = play(s, 250);
    expect(res(end).status).toBe('won');
  });

  it('бросить лот биддера — отозвать его: автоставка снята', () => {
    const s = act(started(mkLot(QUIET), 'w', undefined, 400_000), { type: 'bid.drop', lotId: baseLot.id }).state;
    expect(session(s).autoBid).toBeNull();
    expect(session(tickTo(s, 5000).state).leader).toBeNull();
  });
});
