import { describe, it, expect } from 'vitest';
import { balance, carById, rivalById, rivals } from '../../data';
import { rivalIdOf, rivalSeat } from '../bidding/npc';
import { dayStartMs } from '../day';
import type { GameEvent } from '../events';
import { applyAction } from '../game';
import { huntedModels, rivalRating } from '../rivals/info';
import { createInitialState, type GameState } from '../state';
import { act, at, hall, mkLot, play, QUIET, session, started, tickTo } from '../testing/bidKit';
import { rivalsSystem } from './rivals';

const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('rv', 0), rank: 2, ...over });
const closed = (leader: string | null, price = 1_000_000, status: 'won' | 'lost' | 'unsold' | 'reserve_not_met' = 'lost'): GameEvent[] => [{ type: 'lot.closed', lotId: 'l', status, leader, price }];
const won = (modelId: string): GameEvent => ({ type: 'lot.won', lotId: `w-${modelId}`, modelId, price: 1 });
const stat = (id: string, o: Partial<{ wins: number; spent: number; taken: number; beaten: number; budget: number }> = {}) => ({
  wins: 0, spent: 0, taken: 0, beaten: 0, budget: rivalById.get(id)!.budget.start, ...o,
});
const withStats = (stats: GameState['rivals']['stats'], recent: string[] = []): GameState => fresh({ rivals: { stats, day: 0, recent } });
const modelOf = (cls: string) => [...carById.values()].find((m) => m.class === cls)!.id;

describe('данные соперников', () => {
  it('любимые классы существуют, имена различаются, кошелёк в пределах потолка', () => {
    const classes = new Set([...carById.values()].map((c) => c.class));
    for (const r of rivals) {
      for (const c of r.favoriteClasses) expect(classes, r.id).toContain(c);
      expect(r.budget.start, r.id).toBeLessThanOrEqual(r.budget.cap);
    }
    expect(new Set(rivals.map((r) => r.aggression)).size).toBeGreaterThan(1);
  });
  it('сиденье соперника разбирается обратно', () => {
    expect(rivalIdOf(rivalSeat('mori_motors'))).toBe('mori_motors');
    expect(rivalIdOf('npc3')).toBeNull();
    expect(rivalIdOf('player')).toBeNull();
  });
});

describe('соперники за столом', () => {
  const lots = (cls: string, n = 60) => [...Array(n).keys()].map((i) => mkLot({ id: `r${i}`, modelId: modelOf(cls), marketPrice: 1_000_000, startPrice: 500_000, reserve: null }));
  const seats = (s: GameState, lot: ReturnType<typeof mkLot>) => act(s, { type: 'bid.start', lot, hall }).state.bidding.sessions[0]!.npcs.filter((n) => n.id.startsWith('rival:'));
  const moriSeats = (s: GameState, cls = 'suv', n = 60) => lots(cls, n).flatMap((l) => seats(s, l)).filter((x) => x.id === rivalSeat('mori_motors'));

  it('на ранге 1 соперников нет', () => {
    for (const l of lots('suv')) expect(seats(fresh({ rank: 1 }), l)).toEqual([]);
  });
  it('на любимом классе садятся чаще, чем на чужом; лимит = верхняя граница покупателей + надбавка', () => {
    expect(moriSeats(fresh()).length).toBeGreaterThan(moriSeats(fresh(), 'sedan').length);
    const seat = moriSeats(fresh())[0]!;
    expect(seat.limit).toBe(Math.round(1_000_000 * (balance.bidding.limitShare.max + rivalById.get('mori_motors')!.limitBonus)));
    expect(seat.aggression).toBe(rivalById.get('mori_motors')!.aggression);
  });
  it('кошелёк меньше стартовой цены — за стол не садится; меньше предела — предел урезан до кошелька', () => {
    expect(moriSeats(withStats({ mori_motors: stat('mori_motors', { budget: 499_999 }) }))).toEqual([]);
    const poor = moriSeats(withStats({ mori_motors: stat('mori_motors', { budget: 800_000 }) }));
    expect(poor.length).toBeGreaterThan(0);
    for (const s of poor) expect(s.limit).toBe(800_000);
  });
  it('кошелёк не сдвигает жребий остальных: обычные покупатели и другие соперники те же', () => {
    const others = (s: GameState) => lots('suv').map((l) => seats(s, l).filter((x) => x.id !== rivalSeat('mori_motors')));
    expect(others(withStats({ mori_motors: stat('mori_motors', { budget: 0 }) }))).toEqual(others(fresh()));
  });
  it('охота: на модель, которую игрок часто берёт, садятся чаще и дают больше', () => {
    const model = modelOf('sedan');
    const hunting = withStats({}, Array(balance.rivals.hunt.minWins).fill(model));
    const plain = moriSeats(fresh(), 'sedan', 200);
    const hunted = moriSeats(hunting, 'sedan', 200);
    expect(hunted.length).toBeGreaterThan(plain.length);
    expect(hunted[0]!.limit).toBe(Math.round(1_000_000 * (balance.bidding.limitShare.max + rivalById.get('mori_motors')!.limitBonus + balance.rivals.hunt.limitBonus)));
  });
  it('соперник выиграл лот: итог показывает его лидером; счёт — победа, «увёл у тебя», трата из кошелька', () => {
    const lot = mkLot({ id: 'duel', modelId: modelOf('suv'), marketPrice: 1_000_000, startPrice: 500_000, reserve: null });
    for (let i = 0; i < 80; i++) {
      const s0 = fresh({ seed: `d${i}` });
      const s = act(s0, { type: 'bid.start', lot, hall }).state;
      if (!s.bidding.sessions[0]!.npcs.some((n) => n.id.startsWith('rival:'))) continue;
      const r = tickTo(s, 10 * 60_000);
      const res = r.state.bidding.results.duel!;
      const rid = rivalIdOf(res.leader);
      if (!rid) continue;
      expect(r.events.find((e) => e.type === 'lot.closed')).toMatchObject({ leader: res.leader, price: res.price });
      const counted = rivalsSystem(s0, { type: 'rival.events', events: r.events });
      expect(counted.state.rivals.stats[rid]).toEqual(stat(rid, { wins: 1, taken: 1, spent: res.price, budget: rivalById.get(rid)!.budget.start - res.price }));
      return;
    }
    throw new Error('соперник не выиграл ни одного лота за 80 сидов');
  });
  it('игрок обошёл соперника за столом: событие `rival.beaten`, счёт и сюжетная сцена', () => {
    const lot = mkLot({ ...QUIET, id: 'beat' });
    const s0 = started(lot, 'beat', 10_000_000);
    const rival = { id: rivalSeat('tanaka_trade'), limit: QUIET.startPrice, aggression: 0.5, nextBidAt: null };
    const s1 = { ...s0, rank: 2, bidding: { ...s0.bidding, sessions: [{ ...session(s0), npcs: [...session(s0).npcs, rival] }] } };
    const { s, events } = play(s1, 500, (n) => n === 1000);
    expect(s.bidding.results.beat).toMatchObject({ status: 'won', leader: 'player' });
    expect(events).toContainEqual({ type: 'rival.beaten', rivalId: 'tanaka_trade', lotId: 'beat', price: QUIET.startPrice });
    const r = applyAction(at(s1, 1000), { type: 'bid.place', lotId: 'beat' });
    const done = applyAction(at(r.state, 10 * 60_000), { type: 'bid.tick' });
    expect(done.state.rivals.stats.tanaka_trade).toMatchObject({ beaten: 1, wins: 0 });
    expect([...done.state.story.queue, ...done.state.story.seen]).toContain('tanaka_beaten');
  });
});

describe('счёт и память', () => {
  it('победа соперника: +1 и сумма; победа игрока, непроданный лот, резерв не набран и аноним не считаются', () => {
    const s = fresh();
    const r = rivalsSystem(s, { type: 'rival.events', events: closed('rival:tanaka_trade', 700_000) });
    expect(r.state.rivals.stats).toEqual({ tanaka_trade: stat('tanaka_trade', { wins: 1, taken: 1, spent: 700_000, budget: 6_000_000 - 700_000 }) });
    const twice = rivalsSystem(r.state, { type: 'rival.events', events: closed('rival:tanaka_trade', 300_000) });
    expect(twice.state.rivals.stats.tanaka_trade).toMatchObject({ wins: 2, spent: 1_000_000 });
    for (const ev of [closed('player', 1, 'won'), closed('npc2'), closed(null, 0, 'unsold'), closed('rival:unknown_id'), closed('rival:tanaka_trade', 1, 'reserve_not_met')]) {
      expect(rivalsSystem(s, { type: 'rival.events', events: ev }).state).toBe(s);
    }
  });
  it('кошелёк не уходит в минус', () => {
    const s = withStats({ kobayashi_auto: stat('kobayashi_auto', { budget: 100_000 }) });
    expect(rivalsSystem(s, { type: 'rival.events', events: closed('rival:kobayashi_auto', 900_000) }).state.rivals.stats.kobayashi_auto!.budget).toBe(0);
  });
  it('память — последние победы игрока; охота — модели с minWins победами, чаще выигранные первыми', () => {
    const { memory, minWins } = balance.rivals.hunt;
    const models = Array.from({ length: memory + 3 }, (_, i) => `m${i}`);
    const r = rivalsSystem(fresh(), { type: 'rival.events', events: models.map(won) });
    expect(r.state.rivals.recent).toEqual(models.slice(-memory));
    const n = (m: string, k: number) => Array<string>(k).fill(m);
    expect(huntedModels({ recent: [...n('a', minWins), ...n('b', minWins + 1), 'c'] })).toEqual(['b', 'a']);
    expect(huntedModels({ recent: [...n('b', minWins), ...n('a', minWins)] })).toEqual(['a', 'b']);
    expect(huntedModels({ recent: [...n('a', minWins - 1), 'b'] })).toEqual([]);
  });
});

describe('дни соперников', () => {
  const onDay = (s: GameState, day: number) => rivalsSystem({ ...s, clock: { ...s.clock, gameMs: dayStartMs(day) } }, { type: 'rival.tick' }).state;

  it('пока соперники закрыты — тик ничего не меняет; первый тик открытых — только отметка дня, без покупок задним числом', () => {
    const locked = { ...fresh(), rank: 1 };
    expect(onDay(locked, 5).rivals).toBe(locked.rivals);
    const first = onDay(fresh(), 9);
    expect(first.rivals).toEqual({ stats: {}, day: 9, recent: [] });
    expect(rivalsSystem(first, { type: 'rival.tick' }).state).toBe(first);
    expect(Object.keys(onDay(first, 10).rivals.stats).sort()).toEqual(rivals.map((r) => r.id).sort());
  });
  it('каждый день кошелёк пополняется до потолка, соперники покупают машины вне торгов игрока; детерминированно', () => {
    let s = onDay(fresh(), 0);
    for (let d = 1; d <= 60; d++) s = onDay(s, d);
    for (const r of rivals) {
      const st = s.rivals.stats[r.id]!;
      expect(st.wins, r.id).toBeGreaterThan(10);
      expect(st.taken).toBe(0);
      expect(st.budget).toBeGreaterThanOrEqual(0);
      expect(st.budget).toBeLessThanOrEqual(r.budget.cap);
      // Деньги сходятся: старт + пополнения − траты = остаток (пополнение срезано потолком, поэтому «не больше»).
      expect(st.budget).toBeLessThanOrEqual(r.budget.start + 60 * r.budget.daily - st.spent);
    }
    let again = onDay(fresh(), 0);
    for (let d = 1; d <= 60; d++) again = onDay(again, d);
    expect(again.rivals).toEqual(s.rivals);
    expect(again.rng).toEqual(fresh().rng); // общий ГСЧ игры не тронут
  });
  it('долгое отсутствие: догоняется не больше catchUpDays дней', () => {
    const s0 = onDay(fresh(), 0);
    const far = onDay(s0, 1000);
    const near = onDay(s0, balance.rivals.catchUpDays);
    const sum = (s: GameState) => rivals.reduce((n, r) => n + s.rivals.stats[r.id]!.wins, 0);
    expect(far.rivals.day).toBe(1000);
    expect(sum(far)).toBeLessThanOrEqual(rivals.length * rivals[0]!.buysPerDay * balance.rivals.catchUpDays);
    expect(sum(near)).toBeGreaterThan(0);
  });
  it('рейтинг — по убыванию выигрышей', () => {
    const s = withStats({ kobayashi_auto: stat('kobayashi_auto', { wins: 9 }), tanaka_trade: stat('tanaka_trade', { wins: 3 }) });
    expect(rivalRating(s).map((x) => x.rival.id)).toEqual(['kobayashi_auto', 'tanaka_trade', 'mori_motors']);
  });
  it('тик игры двигает дни соперников', () => {
    const s = fresh();
    expect(applyAction({ ...s, clock: { ...s.clock, gameMs: dayStartMs(3) } }, { type: 'rival.tick' }).state.rivals.day).toBe(3);
  });
});
