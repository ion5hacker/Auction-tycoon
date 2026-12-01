import { describe, expect, it } from 'vitest';
import { dayOf } from '../core/clock';
import { createInitialState, type GameState } from '../core/state';
import { balance } from '../data';
import { DEFAULT_STRATEGY, playDay } from './bot';

const kb = (x: unknown): number => JSON.stringify(x).length / 1024;
const DAY = balance.dayLengthMinutes * 60_000;

describe('размер сейва', () => {
  it('не растёт с каждым игровым днём: после 200 дней бота меньше порога, итоги торгов — только за 2 последних дня', () => {
    let s: GameState = createInitialState('sim', 0);
    let at100 = 0;
    for (let day = 0; day < 200; day++) {
      s = playDay(s, day, DEFAULT_STRATEGY);
      if (day === 99) at100 = kb(s);
    }
    // Замер: ≈ 37 KB на 100-й день и ≈ 33 KB на 200-й (до чистки итогов было 86 и 135 KB).
    expect(kb(s)).toBeLessThan(50);
    expect(kb(s)).toBeLessThan(at100 * 1.2); // вторая сотня дней почти ничего не добавила
    const today = dayOf(s.clock.gameMs, DAY);
    for (const r of Object.values(s.bidding.results)) expect(dayOf(r.endedAtMs, DAY)).toBeGreaterThanOrEqual(today - 1);
  }, 30_000);
});
