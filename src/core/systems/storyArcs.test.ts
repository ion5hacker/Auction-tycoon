import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { applyAction, tickAll } from '../game';
import { createInitialState, type GameState } from '../state';
import { storySystem } from './story';

/** Мир ранга 3 без сыгранного обучения: сцены видно в очереди или в сыгранных. */
const world = (over: Partial<GameState> = {}): GameState => {
  const s = createInitialState('arcs', 0);
  return { ...s, rank: 3, money: 20_000_000, office: { ...s.office, level: 3 }, tutorial: { skipped: true, reached: 99 }, story: { seen: [], queue: [], postcardDay: null }, ...over };
};
const queued = (s: GameState, id: string) => s.story.queue.includes(id) || s.story.seen.includes(id);

describe('сюжет второй волны', () => {
  it('найм ролей-автоматов — своя сцена у каждой', () => {
    for (const [roleId, scene] of [['logistician', 'hire_logistician'], ['buyer', 'hire_buyer'], ['sales_agent', 'hire_sales_agent'], ['treasurer', 'hire_treasurer'], ['marketer', 'hire_marketer']]) {
      const s = applyAction(world({ rank: 4 }), { type: 'staff.hire', roleId: roleId! }).state;
      expect(queued(s, scene!), scene).toBe(true);
    }
  });

  it('прошлое Гэна — по вехам сделок; на 24-й сделке рано', () => {
    const sale = (deals: number) =>
      storySystem({ ...world(), sales: { ...world().sales, stats: { deals, profit: 1 } } }, { type: 'story.events', events: [{ type: 'car.sold', carId: 'c', dealerId: 'dealer_vadim', price: 1, profit: 1 }] }).state;
    expect(queued(sale(24), 'gen_past_founding')).toBe(false);
    expect(queued(sale(25), 'gen_past_founding')).toBe(true);
    expect(queued(sale(100), 'gen_past_apprentice')).toBe(true);
  });

  it('Танака замечает, что игрок берёт одни и те же модели (соперники охотятся)', () => {
    const recent = Array(balance.rivals.hunt.minWins).fill('tomowa_hybria');
    const s = world({ rivals: { stats: {}, day: 0, recent } });
    expect(queued(applyAction(s, { type: 'story.tick' }).state, 'tanaka_hunt')).toBe(true);
    expect(queued(applyAction(world(), { type: 'story.tick' }).state, 'tanaka_hunt')).toBe(false);
  });

  it('уважение Танаки — только когда обходишь его на ранге 4+', () => {
    const beat = (rank: number) => storySystem(world({ rank }), { type: 'story.events', events: [{ type: 'rival.beaten', rivalId: 'tanaka_trade', lotId: 'l', price: 1 }] }).state;
    expect(queued(beat(3), 'tanaka_respect')).toBe(false);
    expect(queued(beat(4), 'tanaka_respect')).toBe(true);
    // Первая победа над ним на ранге 4+ — сначала «обошёл», потом «уважение».
    const both = beat(4).story.queue;
    expect(both.indexOf('tanaka_beaten')).toBeLessThan(both.indexOf('tanaka_respect'));
  });

  it('долг Гэна — вместе с рангом 5; первая подготовка машины и первая заявка в тендере — свои сцены', () => {
    const up = storySystem(world(), { type: 'story.events', events: [{ type: 'rank.up', rank: 5 }] }).state;
    expect(up.story.queue.indexOf('rank_5')).toBeLessThan(up.story.queue.indexOf('gen_past_debt'));
    expect(queued(storySystem(world(), { type: 'story.events', events: [{ type: 'car.repaired', carId: 'c', kind: 'grade' }] }).state, 'first_repair')).toBe(true);
    expect(queued(storySystem(world(), { type: 'story.events', events: [{ type: 'car.repaired', carId: 'c', kind: 'damage' }] }).state, 'first_repair')).toBe(false);
    expect(queued(storySystem(world(), { type: 'story.events', events: [{ type: 'tender.placed', lotId: 'l', amount: 1 }] }).state, 'first_tender')).toBe(true);
  });

  it('тик без событий сцен не добавляет', () => {
    const s = world({ story: { seen: ['prologue'], queue: [], postcardDay: null } });
    expect(tickAll(s).state.story.queue).toEqual([]);
  });
});
