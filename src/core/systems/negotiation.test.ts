import { describe, it, expect } from 'vitest';
import { balance } from '../../data';
import { availableMoney } from '../bidding/cost';
import { acceptBlock, acceptChance, offerBlock } from '../bidding/negotiation';
import { gameStateSchema } from '../../schemas/gameState';
import { createInitialState, type GameState } from '../state';
import { act, at, baseLot, BUSY, hall, mkLot, play, QUIET, started } from '../testing/bidKit';

const R = 400_000; // резерв продавца
const lot = (o = {}) => mkLot({ ...QUIET, reserve: R, ...o });
const id = baseLot.id;
const neg = (s: GameState) => s.bidding.results[id]!.negotiation;
const offer = (s: GameState, o: number) => act(s, { type: 'neg.offer', lotId: id, offer: o });
const accept = (s: GameState) => act(s, { type: 'neg.accept', lotId: id });

/** Состояние сразу после торгов, не дошедших до резерва (игрок поставил на старте). */
const reserveNotMet = (seed = 'n', money?: number) => play(started(lot(), seed, money), 500, (n) => n === 1000).s;
/** Состояние после торгов без единой ставки. */
const unsold = (seed = 'n') => play(started(lot(), seed), 500).s;
const END = () => reserveNotMet().bidding.results[id]!.endedAtMs;

describe('когда доступны переговоры', () => {
  it('не продан, есть резерв — да', () => {
    expect(unsold().bidding.results[id]).toMatchObject({ status: 'unsold' });
    expect(neg(unsold())).toMatchObject({ roundsLeft: balance.negotiation.rounds, counter: null });
  });
  it('резерв не достигнут, лидировал игрок — да', () => {
    expect(reserveNotMet().bidding.results[id]).toMatchObject({ status: 'reserve_not_met', leader: 'player' });
    expect(neg(reserveNotMet())).toBeDefined();
    expect(neg(reserveNotMet())!.expiresAtMs).toBe(END() + balance.negotiation.validMinutes * 60_000);
  });
  it('не продан и резерва нет — нет (ставку надо было делать)', () => {
    const s = play(started(mkLot(QUIET)), 500).s;
    expect(neg(s)).toBeUndefined();
  });
  it('резерв не достигнут, лидировал NPC — нет', () => {
    const s = play(started(mkLot({ ...BUSY, reserve: 9_000_000 }), 'npc-lead'), 250).s;
    expect(s.bidding.results[id]).toMatchObject({ status: 'reserve_not_met' });
    expect(s.bidding.results[id]!.leader).toMatch(/^npc/);
    expect(neg(s)).toBeUndefined();
  });
  it('купленный и проигранный лоты не торгуются', () => {
    expect(neg(play(started(mkLot(QUIET)), 500, (n) => n === 1000).s)).toBeUndefined();
    expect(neg(play(started(mkLot(BUSY)), 250).s)).toBeUndefined();
  });
});

describe('предложение цены', () => {
  it('не ниже резерва — сделка сразу по предложенной цене', () => {
    const r = offer(reserveNotMet(), R + hall.bidStep);
    expect(r.state.bidding.results[id]).toMatchObject({ status: 'won', price: R + hall.bidStep, leader: 'player' });
    expect(neg(r.state)).toBeUndefined();
    expect(r.state.purchases).toHaveLength(1);
    expect(r.state.purchases[0]).toMatchObject({ price: R + hall.bidStep });
    expect(r.events).toEqual([{ type: 'lot.won', lotId: id, modelId: r.state.purchases[0]!.lot.modelId, price: R + hall.bidStep }]);
    expect(availableMoney(r.state)).toBeLessThan(availableMoney(reserveNotMet()));
  });

  it('ниже порога lowball — никогда не принимают, продавец называет встречную цену ≥ резерва', () => {
    for (let i = 0; i < 40; i++) {
      const bad = Math.floor((R * balance.negotiation.lowballShare) / hall.bidStep) * hall.bidStep - hall.bidStep;
      const r = offer(reserveNotMet(`low-${i}`), bad);
      const n = neg(r.state)!;
      expect(r.state.bidding.results[id]!.status).toBe('reserve_not_met');
      expect(n.roundsLeft).toBe(balance.negotiation.rounds - 1);
      expect(n.counter).toBeGreaterThanOrEqual(R);
      expect(n.counter! % hall.bidStep).toBe(0);
    }
  });

  it('шанс согласия растёт с ценой: частота ≈ расчётной вероятности', () => {
    const o = 375_000;
    const p = acceptChance(o, R);
    expect(p).toBeGreaterThan(0.5);
    expect(p).toBeLessThan(0.9);
    let deals = 0;
    const N = 300;
    for (let i = 0; i < N; i++) if (offer(reserveNotMet(`mid-${i}`), o).state.bidding.results[id]!.status === 'won') deals++;
    expect(Math.abs(deals / N - p)).toBeLessThan(0.1);
    // и монотонность
    expect(acceptChance(350_000, R)).toBeLessThan(acceptChance(375_000, R));
    expect(acceptChance(R, R)).toBe(1);
    expect(acceptChance(R * balance.negotiation.lowballShare, R)).toBe(0);
  });

  it('встречную цену можно принять — сделка по ней', () => {
    let s = offer(reserveNotMet('acc'), 300_000).state;
    const counter = neg(s)!.counter!;
    expect(acceptBlock(s, id)).toBeNull();
    const r = accept(s);
    expect(r.state.bidding.results[id]).toMatchObject({ status: 'won', price: counter });
    expect(r.state.purchases[0]!.price).toBe(counter);
    expect(r.state.purchases[0]!.cost).toBeGreaterThan(counter);
    s = r.state;
    expect(accept(s).state).toBe(s); // повторно — нечего
  });

  it('встречная цена не растёт от раунда к раунду', () => {
    let s = reserveNotMet('hard');
    let prev = Infinity;
    for (let i = 0; i < balance.negotiation.rounds; i++) {
      s = offer(s, 300_000 + i * hall.bidStep).state;
      const c = neg(s)!.counter!;
      expect(c).toBeLessThanOrEqual(prev);
      expect(c).toBeGreaterThanOrEqual(R);
      prev = c;
    }
  });

  it('раунды кончаются: новое предложение невозможно, но встречную цену принять можно', () => {
    let s = reserveNotMet('rounds');
    for (let i = 0; i < balance.negotiation.rounds; i++) s = offer(s, 300_000).state;
    expect(neg(s)!.roundsLeft).toBe(0);
    expect(offerBlock(s, id, R)).toBe('rounds');
    expect(offer(s, R).state).toBe(s);
    expect(acceptBlock(s, id)).toBeNull();
    expect(accept(s).state.bidding.results[id]!.status).toBe('won');
  });

  it('по истечении срока переговоры закрыты', () => {
    const s = reserveNotMet('exp');
    const late = at(s, neg(s)!.expiresAtMs);
    expect(offerBlock(late, id, R)).toBe('expired');
    expect(offer(late, R).state).toBe(late);
    const withCounter = offer(s, 300_000).state;
    expect(acceptBlock(at(withCounter, neg(withCounter)!.expiresAtMs), id)).toBe('expired');
  });

  it('проверки предложения: шаг, минимум, деньги, нет переговоров', () => {
    const s = reserveNotMet();
    expect(offerBlock(s, id, 305_500)).toBe('step');
    expect(offerBlock(s, id, 100_000)).toBe('low'); // ниже ставки/старта
    expect(offerBlock(s, id, 375_000)).toBeNull();
    expect(offerBlock(reserveNotMet('poor', 300_000), id, R)).toBe('funds');
    expect(offerBlock(s, 'zzz', R)).toBe('none');
    expect(acceptBlock(s, id)).toBe('no_counter');
    expect(offer(s, 305_500).state).toBe(s);
  });

  it('на непроданном лоте нижняя граница — стартовая цена', () => {
    const s = unsold();
    expect(offerBlock(s, id, QUIET.startPrice - hall.bidStep)).toBe('low');
    expect(offerBlock(s, id, QUIET.startPrice)).toBeNull();
  });

  it('состояние с идущими переговорами сериализуется и проходит схему сейва', () => {
    const s = offer(reserveNotMet(), 300_000).state;
    const copy = JSON.parse(JSON.stringify(s)) as GameState;
    expect(gameStateSchema.safeParse(copy).success).toBe(true);
    expect(accept(copy).state.bidding.results[id]).toEqual(accept(s).state.bidding.results[id]);
  });

  it('вход не мутируется, повторяемость при том же сиде', () => {
    const s = reserveNotMet('pure');
    const snap = structuredClone(s);
    const a = offer(s, 325_000).state;
    expect(s).toEqual(snap);
    expect(offer(reserveNotMet('pure'), 325_000).state).toEqual(a);
    expect(createInitialState('x', 0).bidding.results).toEqual({});
  });
});
