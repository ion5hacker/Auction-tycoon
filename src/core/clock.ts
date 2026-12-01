/**
 * Игровое время идёт от реальных часов. Реальное «сейчас» всегда приходит
 * аргументом (core не читает Date.now), поэтому тесты детерминированы.
 */
export interface ClockState {
  /** Накопленное игровое время, мс. */
  gameMs: number;
  /** Реальное время последнего обновления, мс (epoch). */
  lastRealMs: number;
}

export interface AdvanceResult {
  clock: ClockState;
  /** Сколько игрового времени прошло, мс. */
  elapsedMs: number;
  /** Офлайн-прогресс был обрезан лимитом. */
  capped: boolean;
}

export function createClock(nowMs: number): ClockState {
  return { gameMs: 0, lastRealMs: nowMs };
}

export function advanceClock(clock: ClockState, nowMs: number, maxElapsedMs: number): AdvanceResult {
  const raw = Math.max(0, nowMs - clock.lastRealMs); // часы назад — не откатываем игру
  const elapsedMs = Math.min(raw, maxElapsedMs);
  return {
    clock: { gameMs: clock.gameMs + elapsedMs, lastRealMs: nowMs },
    elapsedMs,
    capped: raw > maxElapsedMs,
  };
}

export const hoursToMs = (h: number): number => h * 3_600_000;

/** Номер игрового дня (с 0; день 0 — понедельник) по накопленному игровому времени. */
export const dayOf = (gameMs: number, dayLengthMs: number): number => Math.floor(gameMs / dayLengthMs);

/** Где мы внутри игрового дня: номер дня, сколько прошло и осталось до смены, доля 0…1. */
export interface DayProgress {
  day: number;
  elapsedMs: number;
  remainingMs: number;
  share: number;
}

export function dayProgress(gameMs: number, dayLengthMs: number): DayProgress {
  const day = dayOf(gameMs, dayLengthMs);
  const elapsedMs = gameMs - day * dayLengthMs;
  return { day, elapsedMs, remainingMs: dayLengthMs - elapsedMs, share: elapsedMs / dayLengthMs };
}
