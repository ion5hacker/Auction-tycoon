import { describe, expect, it } from 'vitest';
import { applyAction, tickAll } from '../game';
import { createInitialState, type GameState } from '../state';
import { storySystem } from './story';
import { storyTick } from '../story/queue';

const fresh = (seed = 'story') => createInitialState(seed, 0);
const tick = (s: GameState) => storySystem(s, { type: 'story.tick' }).state;
const close = (s: GameState, sceneId: string) => storySystem(s, { type: 'story.close', sceneId }).state;
const soldOnce = (s: GameState): GameState => ({ ...s, sales: { ...s.sales, stats: { deals: 1, profit: 0 } } });

describe('система story', () => {
  it('новая игра: сначала пролог, за ним сцена первого шага обучения', () => {
    expect(tick(fresh()).story).toEqual({ seen: [], queue: ['prologue', 'tutorial_first_bid'], postcardDay: null });
  });

  it('сцена играет один раз: закрытая уходит в сыгранные и больше не встаёт в очередь', () => {
    let s = tick(fresh());
    s = close(close(s, 'prologue'), 'tutorial_first_bid');
    expect(s.story).toEqual({ seen: ['prologue', 'tutorial_first_bid'], queue: [], postcardDay: null });
    expect(tick(s)).toBe(s);
  });

  it('тик без перемен не меняет состояние (ссылка та же)', () => {
    const s = tick(fresh());
    expect(tick(s)).toBe(s);
    expect(storySystem(s, { type: 'story.close', sceneId: 'nope' }).state).toBe(s);
  });

  it('шаг пройден, пока сцена ждала, — сцена снимается; встаёт сцена нового шага', () => {
    let s = close(tick(fresh()), 'prologue');
    s = { ...s, bidding: { ...s.bidding, results: { x: { status: 'lost' } as never } } };
    s = tick(s);
    expect(s.story.queue).toEqual(['tutorial_win_lot']);
    expect(s.story.seen).toContain('tutorial_first_bid');
  });

  it('обучение пропущено или пройдено — сцен обучения нет', () => {
    const skipped = tick({ ...fresh(), tutorial: { skipped: true, reached: 0 } });
    expect(skipped.story.queue).toEqual(['prologue']);
    expect(tick(soldOnce(fresh())).story.queue).toEqual(['prologue']);
  });

  it('очередь не длиннее balance.story.maxQueue: лишнее считается сыгранным', () => {
    const s = storySystem(fresh(), { type: 'story.tick' }).state;
    expect(s.story.queue.length).toBeLessThanOrEqual(2);
  });

  it('детерминизм: одно и то же состояние — одна и та же очередь', () => {
    expect(tick(fresh('a')).story).toEqual(tick(fresh('b')).story);
  });

  it('tickAll ставит сцены в очередь, applyAction закрывает', () => {
    const s = tickAll(fresh()).state;
    expect(s.story.queue[0]).toBe('prologue');
    expect(applyAction(s, { type: 'story.close', sceneId: 'prologue' }).state.story.seen).toEqual(['prologue']);
  });

  it('продажа: в плюс / в минус, первая сделка с дилером, не в рублях — каждая сцена один раз', () => {
    const base = { ...fresh(), story: { seen: ['prologue', 'tutorial_first_bid'], queue: [], postcardDay: null } };
    const sold = (dealerId: string, profit: number) => storySystem(base, { type: 'story.events', events: [{ type: 'car.sold', carId: 'c', dealerId, price: 1, profit }] }).state.story.queue;
    expect(sold('dealer_vadim', 5)).toEqual(['first_profit', 'dealer_vadim_first']);
    expect(sold('dealer_vadim', -5)).toEqual(['first_loss', 'dealer_vadim_first']);
    // Монгольский дилер: курс (30) важнее голоса дилера (20) — в очереди раньше; все три помещаются в очередь.
    const mn = storySystem(base, { type: 'story.events', events: [{ type: 'car.sold', carId: 'c', dealerId: 'dealer_bat', price: 1, profit: 5 }] }).state.story;
    expect(mn.queue).toEqual(['first_profit', 'first_fx', 'dealer_bat_first']);
  });

  it('match: повышение до ранга 3 — карточка и юрист, до ранга 2 — своя сцена', () => {
    const base = { ...fresh(), story: { seen: ['prologue', 'tutorial_first_bid'], queue: [], postcardDay: null } };
    const up = (rank: number) => storySystem(base, { type: 'story.events', events: [{ type: 'rank.up', rank }] }).state.story.queue;
    expect(up(2)).toEqual(['rank_2']);
    expect(up(3)).toEqual(['rank_3', 'lawyer']);
  });

  it('соперник Танака: только когда лот ушёл именно ему', () => {
    const base = { ...fresh(), story: { seen: ['prologue', 'tutorial_first_bid'], queue: [], postcardDay: null } };
    const closed = (leader: string) => storySystem(base, { type: 'story.events', events: [{ type: 'lot.closed', lotId: 'l', status: 'lost', leader, price: 1 }] }).state;
    expect(closed('rival:mori_motors')).toBe(base);
    expect(closed('rival:tanaka_trade').story.queue).toEqual(['tanaka_first']);
  });

  it('первая в очереди (уже на экране) не сдвигается более важной сценой', () => {
    const base = { ...fresh(), story: { seen: ['prologue', 'tutorial_first_bid'], queue: ['first_branch'], postcardDay: null } };
    const s = storySystem(base, { type: 'story.events', events: [{ type: 'rank.up', rank: 6 }] }).state;
    expect(s.story.queue).toEqual(['first_branch', 'rank_6']);
  });

  it('подсказка из интерфейса и проверка состояния', () => {
    const base = { ...fresh(), story: { seen: ['prologue', 'tutorial_first_bid'], queue: [], postcardDay: null } };
    expect(storySystem(base, { type: 'story.cue', cue: 'remarks_untranslated' }).state.story.queue).toEqual(['oda_remarks']);
    const overdue: GameState = { ...base, loans: { items: [{ id: 'loan-1', bankId: 'small_bank', principal: 1, takenAtMs: 0, dueDay: 0 }], taken: 1, paidThroughDay: -1 } };
    const s = { ...overdue, clock: { ...overdue.clock, gameMs: 1e9 } };
    expect(storyTick(s).story.queue).toContain('accreditation_suspended');
  });

  it('«показать пролог снова»: сыгранная сцена встаёт первой, после показа снова сыграна', () => {
    let s = close(close(tick(fresh()), 'prologue'), 'tutorial_first_bid');
    s = storySystem(s, { type: 'story.replay', sceneId: 'prologue' }).state;
    expect(s.story.queue).toEqual(['prologue']);
    expect(tick(s)).toBe(s);
    expect(close(s, 'prologue').story).toEqual({ seen: ['tutorial_first_bid', 'prologue'], queue: [], postcardDay: null });
  });
});
