import { describe, expect, it } from 'vitest';
import { balance, sceneById, story } from '../../data';
import { DAY_MS } from '../day';
import { applyAction, tickAll } from '../game';
import { createInitialState, type GameState } from '../state';
import { nextPostcard, postcardTick } from './postcards';

const { afterScene, everyDays } = balance.story.postcards;
const postcards = story.filter((sc) => sc.trigger.on === 'postcard');
const at = (s: GameState, day: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: day * DAY_MS + 1 } });
/** Финал сыгран, обучение позади. */
const afterFinale = (over: Partial<GameState> = {}): GameState => {
  const s = createInitialState('postcards', 0);
  return { ...s, rank: 6, tutorial: { skipped: true, reached: 99 }, story: { seen: ['prologue', afterScene], queue: [], postcardDay: null }, ...over };
};
/** Досмотреть сцену в начале очереди. */
const close = (s: GameState): GameState => applyAction(s, { type: 'story.close', sceneId: s.story.queue[0]! }).state;

describe('открытки Гэна после финала', () => {
  it('до финала открыток нет и отсчёт не идёт', () => {
    const s = createInitialState('postcards', 0);
    expect(postcardTick(at(s, 300))).toEqual(at(s, 300));
  });

  it('после финала: первый тик отмечает день, открытка — через `everyDays` дней, не раньше', () => {
    const s = postcardTick(at(afterFinale(), 100));
    expect(s.story.postcardDay).toBe(100);
    expect(s.story.queue).toEqual([]);
    expect(postcardTick(at(s, 100 + everyDays - 1)).story.queue).toEqual([]);
    const due = postcardTick(at(s, 100 + everyDays));
    expect(due.story.queue).toHaveLength(1);
    expect(sceneById.get(due.story.queue[0]!)!.trigger.on).toBe('postcard');
    expect(due.story.postcardDay).toBe(100 + everyDays);
  });

  it('очередь занята — открытка ждёт; долгий офлайн даёт одну открытку, а не все', () => {
    const s = { ...afterFinale(), story: { seen: ['prologue', afterScene], queue: ['rank_6'], postcardDay: 0 } };
    expect(postcardTick(at(s, 500)).story.queue).toEqual(['rank_6']);
    const free = postcardTick(at({ ...s, story: { ...s.story, queue: [] } }, 500));
    expect(free.story.queue).toHaveLength(1);
  });

  it('намёки и обычные чередуются; намёк о механике, которой игрок пользуется, не приходит', () => {
    // Игрок без филиалов, складов, судна, коллекции и легенд: первым — намёк (последней была не открытка).
    const first = nextPostcard(afterFinale())!;
    expect(first.trigger.when).toBeDefined();
    const afterHint = afterFinale({ story: { seen: ['prologue', afterScene, first.id], queue: [], postcardDay: 0 } });
    expect(nextPostcard(afterHint)!.trigger.when).toBeUndefined();
    // С филиалом намёк про филиалы не приходит никогда.
    const withBranch = afterFinale({ branches: { owned: ['branch_russia'], paidThroughDay: 0 } });
    let s = withBranch;
    for (let k = 0; k < postcards.length; k++) {
      s = postcardTick(at(s, k * everyDays));
      s = postcardTick(at(s, k * everyDays + everyDays));
      if (s.story.queue[0]) s = close(s);
    }
    const got = s.story.seen.filter((id) => sceneById.get(id)?.trigger.on === 'postcard');
    expect(got).not.toContain('postcard_branches');
    expect(got.length).toBe(postcards.length - 1);
  });

  it('через обычный игровой тик: отсчёт после финала, открытка встаёт в очередь сюжета', () => {
    const start = tickAll(at(afterFinale(), 10)).state;
    expect(start.story.postcardDay).toBe(10);
    const later = tickAll({ ...start, clock: { ...start.clock, gameMs: (10 + everyDays) * DAY_MS + 1 } }).state;
    expect(later.story.queue.some((id) => sceneById.get(id)?.trigger.on === 'postcard')).toBe(true);
  });

  it('открытки — после сцены финала из баланса; у каждой есть реплики Гэна', () => {
    expect(sceneById.has(afterScene)).toBe(true);
    expect(postcards.length).toBeGreaterThanOrEqual(5);
    for (const p of postcards) expect(p.lines.some((l) => l.speaker === 'gen'), p.id).toBe(true);
  });
});
