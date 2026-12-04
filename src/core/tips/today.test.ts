import { describe, expect, it } from 'vitest';
import { tips } from '../../data';
import { DAY_MS } from '../day';
import { createInitialState, type GameState } from '../state';
import { availableTips, tipOfDay } from './today';

const at = (s: GameState, day: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: day * DAY_MS + 1 } });

describe('совет дня', () => {
  it('один на игровой день: в течение дня тот же, сейв не меняется', () => {
    const s = createInitialState('tips', 0);
    const morning = at(s, 5);
    const evening = { ...morning, clock: { ...morning.clock, gameMs: morning.clock.gameMs + DAY_MS - 2 } };
    expect(tipOfDay(evening)).toBe(tipOfDay(morning));
  });

  it('за круг из N дней каждый уместный совет — ровно раз; вчерашний сегодня не повторяется, и на стыке кругов тоже', () => {
    for (const seed of ['tips', 'a', 'b', 'c']) {
      const s = createInitialState(seed, 0);
      const n = availableTips(s).length;
      for (let cycle = 0; cycle < 3; cycle++) {
        const ids = Array.from({ length: n }, (_, k) => tipOfDay(at(s, cycle * n + k))!.id);
        expect(new Set(ids).size).toBe(n);
      }
      for (let d = 1; d < 4 * n; d++) expect(tipOfDay(at(s, d))!.id).not.toBe(tipOfDay(at(s, d - 1))!.id);
    }
  });

  it('совет о том, чего ещё нет, не показывается: на ранге 1 — только советы без условий', () => {
    const s = createInitialState('tips', 0);
    expect(availableTips(s).every((t) => !t.requires)).toBe(true);
    const top = { ...s, rank: 6, money: 1e9, office: { ...s.office, level: 4 } };
    expect(availableTips(top).length).toBe(tips.length);
    for (let d = 0; d < 60; d++) expect(availableTips(s)).toContain(tipOfDay(at(s, d)));
  });
});
