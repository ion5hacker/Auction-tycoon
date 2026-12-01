import { describe, expect, it } from 'vitest';
import { story } from '../../data';
import { applyAction, tickAll } from '../game';
import { createInitialState, type GameState } from '../state';
import { storySystem } from './story';

const fresh = (seed = 'story') => createInitialState(seed, 0);
const tick = (s: GameState) => storySystem(s, { type: 'story.tick' }).state;
const close = (s: GameState, sceneId: string) => storySystem(s, { type: 'story.close', sceneId }).state;
const soldOnce = (s: GameState): GameState => ({ ...s, sales: { ...s.sales, stats: { deals: 1, profit: 0 } } });

describe('система story', () => {
  it('новая игра: сначала пролог, за ним сцена первого шага обучения', () => {
    expect(tick(fresh()).story).toEqual({ seen: [], queue: ['prologue', 'tutorial_first_bid'] });
  });

  it('сцена играет один раз: закрытая уходит в сыгранные и больше не встаёт в очередь', () => {
    let s = tick(fresh());
    s = close(close(s, 'prologue'), 'tutorial_first_bid');
    expect(s.story).toEqual({ seen: ['prologue', 'tutorial_first_bid'], queue: [] });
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
    const skipped = tick({ ...fresh(), tutorial: { skipped: true } });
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

  it('сцены по событиям: срабатывают от событий роутера с учётом requires и when', () => {
    // Сцен на события в данных этой сессии ещё нет: проверяем механизм на подменённых данных.
    const extra = { id: 'test_loss', trigger: { on: 'car.sold' as const, when: 'profitNegative' as const }, priority: 10, lines: story[0]!.lines };
    story.push(extra);
    try {
      const s = { ...fresh(), story: { seen: ['prologue'], queue: [] } };
      const win = storySystem(s, { type: 'story.events', events: [{ type: 'car.sold', carId: 'c', price: 1, profit: 5 }] }).state;
      expect(win).toBe(s);
      const loss = storySystem(s, { type: 'story.events', events: [{ type: 'car.sold', carId: 'c', price: 1, profit: -5 }] }).state;
      expect(loss.story.queue).toEqual(['test_loss']);
    } finally {
      story.pop();
    }
  });
});
