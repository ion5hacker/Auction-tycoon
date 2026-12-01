import { describe, it, expect } from 'vitest';
import { advanceClock, createClock, dayOf, dayProgress, hoursToMs } from './clock';

describe('clock', () => {
  it('прибавляет прошедшее время', () => {
    const r = advanceClock(createClock(1000), 4000, hoursToMs(12));
    expect(r.elapsedMs).toBe(3000);
    expect(r.clock).toEqual({ gameMs: 3000, lastRealMs: 4000, rewindDebtMs: 0 });
    expect(r.capped).toBe(false);
  });

  it('обрезает офлайн-прогресс лимитом', () => {
    const r = advanceClock(createClock(0), hoursToMs(30), hoursToMs(12));
    expect(r.elapsedMs).toBe(hoursToMs(12));
    expect(r.capped).toBe(true);
    expect(r.clock.lastRealMs).toBe(hoursToMs(30));
  });

  it('часы, перемотанные назад, не откатывают игру', () => {
    const r = advanceClock({ gameMs: 500, lastRealMs: 9000, rewindDebtMs: 0 }, 1000, hoursToMs(1));
    expect(r.elapsedMs).toBe(0);
    expect(r.clock).toEqual({ gameMs: 500, lastRealMs: 1000, rewindDebtMs: 8000 });
  });

  it('T9: перевёл часы назад и обратно — лишнего офлайн-прогресса нет', () => {
    const H = hoursToMs(1);
    const JUMP = 60_000;
    let c = { gameMs: 0, lastRealMs: 100 * H, rewindDebtMs: 0 };
    c = advanceClock(c, 90 * H, 12 * H, JUMP).clock; // назад на 10 ч
    expect(c.rewindDebtMs).toBe(10 * H);
    const back = advanceClock(c, 100 * H + 5 * 60_000, 12 * H, JUMP); // вернул часы: на деле прошло 5 минут
    expect(back.elapsedMs).toBe(5 * 60_000);
    expect(back.clock.rewindDebtMs).toBe(0);
  });

  it('пока часы отстают, игра идёт обычным ходом; долг гасит только прыжок', () => {
    const H = hoursToMs(1);
    let c = { gameMs: 0, lastRealMs: 10 * H, rewindDebtMs: 0 };
    c = advanceClock(c, 8 * H, 12 * H, 60_000).clock;
    const tick = advanceClock(c, 8 * H + 1000, 12 * H, 60_000);
    expect(tick.elapsedMs).toBe(1000);
    expect(tick.clock.rewindDebtMs).toBe(2 * H);
    // настоящее отсутствие 3 ч после перемотки: 2 ч уходят на долг, 1 ч — в игру
    const away = advanceClock(tick.clock, 11 * H + 1000, 12 * H, 60_000);
    expect(away.elapsedMs).toBe(H);
    expect(away.clock.rewindDebtMs).toBe(0);
  });

  it('долг не больше лимита офлайна; без перемотки офлайн засчитывается как раньше', () => {
    const H = hoursToMs(1);
    const c = advanceClock({ gameMs: 0, lastRealMs: 100 * H, rewindDebtMs: 0 }, 0, 12 * H, 60_000).clock;
    expect(c.rewindDebtMs).toBe(12 * H);
    const r = advanceClock(createClock(0), 5 * H, 12 * H, 60_000);
    expect(r).toMatchObject({ elapsedMs: 5 * H, capped: false });
  });

  it('номер игрового дня', () => {
    expect([0, 59_999, 60_000, 150_000].map((ms) => dayOf(ms, 60_000))).toEqual([0, 0, 1, 2]);
  });
});

describe('dayProgress', () => {
  it('день, прошло, осталось и доля внутри игрового дня', () => {
    expect(dayProgress(0, 60_000)).toEqual({ day: 0, elapsedMs: 0, remainingMs: 60_000, share: 0 });
    expect(dayProgress(45_000, 60_000)).toEqual({ day: 0, elapsedMs: 45_000, remainingMs: 15_000, share: 0.75 });
    expect(dayProgress(150_000, 60_000)).toEqual({ day: 2, elapsedMs: 30_000, remainingMs: 30_000, share: 0.5 });
  });
  it('ровно на смене дня — начало следующего', () => {
    expect(dayProgress(120_000, 60_000)).toMatchObject({ day: 2, elapsedMs: 0, remainingMs: 60_000 });
  });
});
