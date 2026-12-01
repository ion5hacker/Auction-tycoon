import { describe, it, expect } from 'vitest';
import { balance, carById, rivalById, rivals } from '../../data';
import { rivalIdOf, rivalSeat } from '../bidding/npc';
import { applyAction } from '../game';
import { createInitialState, type GameState } from '../state';
import { act, hall, mkLot, tickTo } from '../testing/bidKit';
import { rivalsSystem } from './rivals';

const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('rv', 0), rank: 2, ...over });
const closed = (leader: string | null, price = 1_000_000, status: 'won' | 'lost' | 'unsold' = 'lost') => [{ type: 'lot.closed' as const, lotId: 'l', status, leader, price }];

describe('данные соперников', () => {
  it('любимые классы существуют, имена различаются', () => {
    const classes = new Set([...carById.values()].map((c) => c.class));
    for (const r of rivals) for (const c of r.favoriteClasses) expect(classes, r.id).toContain(c);
    expect(new Set(rivals.map((r) => r.aggression)).size).toBeGreaterThan(1);
  });
  it('сиденье соперника разбирается обратно', () => {
    expect(rivalIdOf(rivalSeat('mori_motors'))).toBe('mori_motors');
    expect(rivalIdOf('npc3')).toBeNull();
    expect(rivalIdOf('player')).toBeNull();
  });
});

describe('соперники за столом', () => {
  const lots = (cls: string) => [...Array(60).keys()].map((i) => mkLot({ id: `r${i}`, modelId: [...carById.values()].find((m) => m.class === cls)!.id, marketPrice: 1_000_000, startPrice: 500_000, reserve: null }));
  const seats = (s: GameState, lot: ReturnType<typeof mkLot>) => act(s, { type: 'bid.start', lot, hall }).state.bidding.sessions[0]!.npcs.filter((n) => n.id.startsWith('rival:'));

  it('на ранге 1 соперников нет', () => {
    for (const l of lots('suv')) expect(seats(fresh({ rank: 1 }), l)).toEqual([]);
  });
  it('на любимом классе садятся чаще, чем на чужом; лимит = верхняя граница покупателей + надбавка', () => {
    const count = (cls: string) => lots(cls).reduce((n, l) => n + seats(fresh(), l).filter((x) => x.id === rivalSeat('mori_motors')).length, 0);
    expect(count('suv')).toBeGreaterThan(count('sedan'));
    const seat = lots('suv').flatMap((l) => seats(fresh(), l)).find((x) => x.id === rivalSeat('mori_motors'))!;
    expect(seat.limit).toBe(Math.round(1_000_000 * (balance.bidding.limitShare.max + rivalById.get('mori_motors')!.limitBonus)));
    expect(seat.aggression).toBe(rivalById.get('mori_motors')!.aggression);
  });
  it('соперник может выиграть лот: итог лота показывает его лидером, победа записывается в счёт', () => {
    const lot = mkLot({ id: 'duel', modelId: [...carById.values()].find((m) => m.class === 'suv')!.id, marketPrice: 1_000_000, startPrice: 500_000, reserve: null });
    for (let i = 0; i < 80; i++) {
      const s0 = fresh({ seed: `d${i}` });
      const s = act(s0, { type: 'bid.start', lot, hall }).state;
      if (!s.bidding.sessions[0]!.npcs.some((n) => n.id.startsWith('rival:'))) continue;
      const r = tickTo(s, 10 * 60_000);
      const res = r.state.bidding.results.duel!;
      const rid = rivalIdOf(res.leader);
      if (!rid) continue;
      const ev = r.events.find((e) => e.type === 'lot.closed')!;
      expect(ev).toMatchObject({ leader: res.leader, price: res.price });
      const after = applyAction(r.state, { type: 'sale.tick' }); // роутер не дублирует счёт
      expect(after.state.rivals).toEqual(r.state.rivals);
      const counted = rivalsSystem(s0, { type: 'rival.events', events: r.events });
      expect(counted.state.rivals[rid]).toEqual({ wins: 1, spent: res.price });
      return;
    }
    throw new Error('соперник не выиграл ни одного лота за 80 сидов');
  });
});

describe('счёт', () => {
  it('победа соперника: +1 и сумма; победа игрока, непроданный лот и анонимный покупатель не считаются', () => {
    const s = fresh();
    const r = rivalsSystem(s, { type: 'rival.events', events: closed('rival:tanaka_trade', 700_000) });
    expect(r.state.rivals).toEqual({ tanaka_trade: { wins: 1, spent: 700_000 } });
    const twice = rivalsSystem(r.state, { type: 'rival.events', events: closed('rival:tanaka_trade', 300_000) });
    expect(twice.state.rivals.tanaka_trade).toEqual({ wins: 2, spent: 1_000_000 });
    for (const ev of [closed('player', 1, 'won'), closed('npc2'), closed(null, 0, 'unsold'), closed('rival:unknown_id')]) {
      expect(rivalsSystem(s, { type: 'rival.events', events: ev }).state).toBe(s);
    }
  });
});
