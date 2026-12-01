import { describe, it, expect } from 'vitest';
import { auctionById, auctions, balance, cars } from '../../data';
import { applyAction } from '../game';
import { generateLots } from '../lots/generate';
import { createInitialState, type GameState } from '../state';
import { daySummary } from '../ledger';

const hok = auctionById.get('hokkaido_regional')!;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('halls', 0), money: 10_000_000, ...over });
const join = (s: GameState, hallId = hok.id) => applyAction(s, { type: 'hall.join', hallId });

describe('залы', () => {
  it('в начале открыт только первый зал; у второго условия и взнос из данных', () => {
    expect(fresh().halls.joined).toEqual(['tokyo_central']);
    expect(hok.membershipFee).toBeGreaterThan(0);
    expect(hok.requires.rank).toBeGreaterThan(1);
  });
  it('вступление: нужен ранг и деньги; взнос списывается один раз, запись в книге учёта', () => {
    const low = fresh();
    expect(join(low).state).toBe(low);
    const poor = fresh({ rank: hok.requires.rank!, money: hok.membershipFee - 1 });
    expect(join(poor).state).toBe(poor);
    const ok = fresh({ rank: hok.requires.rank! });
    const r = join(ok);
    expect(r.state.halls.joined).toEqual(['tokyo_central', hok.id]);
    expect(r.state.money).toBe(ok.money - hok.membershipFee);
    expect(daySummary(r.state.ledger, 0).office).toBe(hok.membershipFee);
    expect(r.events).toContainEqual({ type: 'hall.joined', hallId: hok.id, fee: hok.membershipFee });
    expect(join(r.state).state).toBe(r.state);
    expect(join(ok, 'nope').state).toBe(ok);
  });
  it('торги в зале, в который не вступил, не начинаются; после вступления — начинаются', () => {
    const day = [...Array(14).keys()].find((d) => generateLots(hok, d, 'halls').length > 0)!;
    const lot = generateLots(hok, day, 'halls')[0]!;
    // Часы — в день торгов лота: живые торги идут только в свой день.
    const s0 = fresh({ rank: hok.requires.rank! });
    const s = { ...s0, clock: { ...s0.clock, gameMs: day * balance.dayLengthMinutes * 60_000 }, events: { active: [], generatedThroughDay: 99 } };
    expect(applyAction(s, { type: 'bid.start', lot, hall: hok }).state.bidding.sessions).toEqual([]);
    const joined = join(s).state;
    expect(applyAction(joined, { type: 'bid.start', lot, hall: hok }).state.bidding.sessions).not.toEqual([]);
  });
  it('характер зала: региональный чаще даёт внедорожники и кей-кары, чем столичный', () => {
    const share = (hallId: string) => {
      const h = auctionById.get(hallId)!;
      let want = 0, all = 0;
      for (let d = 0; d < 70; d++) for (const l of generateLots(h, d, 'w')) {
        all++;
        if (['suv', 'kei', 'truck'].includes(cars.find((c) => c.id === l.modelId)!.class)) want++;
      }
      return want / all;
    };
    expect(share(hok.id)).toBeGreaterThan(share(auctions[0]!.id) + 0.2);
  });
});
