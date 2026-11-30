import { describe, it, expect } from 'vitest';
import { advanceClock, createClock, dayOf, hoursToMs } from './clock';

describe('clock', () => {
  it('прибавляет прошедшее время', () => {
    const r = advanceClock(createClock(1000), 4000, hoursToMs(12));
    expect(r.elapsedMs).toBe(3000);
    expect(r.clock).toEqual({ gameMs: 3000, lastRealMs: 4000 });
    expect(r.capped).toBe(false);
  });

  it('обрезает офлайн-прогресс лимитом', () => {
    const r = advanceClock(createClock(0), hoursToMs(30), hoursToMs(12));
    expect(r.elapsedMs).toBe(hoursToMs(12));
    expect(r.capped).toBe(true);
    expect(r.clock.lastRealMs).toBe(hoursToMs(30));
  });

  it('часы, перемотанные назад, не откатывают игру', () => {
    const r = advanceClock({ gameMs: 500, lastRealMs: 9000 }, 1000, hoursToMs(1));
    expect(r.elapsedMs).toBe(0);
    expect(r.clock.gameMs).toBe(500);
  });

  it('номер игрового дня', () => {
    expect([0, 59_999, 60_000, 150_000].map((ms) => dayOf(ms, 60_000))).toEqual([0, 0, 1, 2]);
  });
});
