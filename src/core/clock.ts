/**
 * Игровое время идёт от реальных часов. Реальное «сейчас» всегда приходит
 * аргументом (core не читает Date.now), поэтому тесты детерминированы.
 */
export interface ClockState {
  /** Накопленное игровое время, мс. */
  gameMs: number;
  /** Реальное время последнего обновления, мс (epoch). */
  lastRealMs: number;
  /**
   * «Долг перемотки» (v36): на сколько часы устройства уходили назад. Крупный прыжок вперёд сначала гасит его —
   * «перевёл назад и обратно» не даёт лишнего офлайн-прогресса, даже через перезапуск игры.
   */
  rewindDebtMs: number;
}

export interface AdvanceResult {
  clock: ClockState;
  /** Сколько игрового времени прошло, мс. */
  elapsedMs: number;
  /** Офлайн-прогресс был обрезан лимитом. */
  capped: boolean;
}

export function createClock(nowMs: number): ClockState {
  return { gameMs: 0, lastRealMs: nowMs, rewindDebtMs: 0 };
}

/**
 * Сдвигает игровое время к реальному «сейчас».
 * - Часы назад: игра не откатывается, отставание копится в `rewindDebtMs` (не больше `maxElapsedMs`) и отсчёт идёт от нового «сейчас» —
 *   пока часы отстают, игра не замирает.
 * - Шаг вперёд до `jumpMs` — обычный ход часов, засчитывается целиком. Больше — прыжок (офлайн или перевод часов):
 *   сначала гасит долг перемотки, остаток идёт в игру, но не больше `maxElapsedMs`.
 * Прыжок вперёд без перемотки назад от настоящего отсутствия не отличить (нужно серверное время) — он засчитывается.
 */
export function advanceClock(clock: ClockState, nowMs: number, maxElapsedMs: number, jumpMs: number = Infinity): AdvanceResult {
  if (nowMs < clock.lastRealMs) {
    const rewindDebtMs = Math.min(maxElapsedMs, clock.rewindDebtMs + (clock.lastRealMs - nowMs));
    return { clock: { ...clock, lastRealMs: nowMs, rewindDebtMs }, elapsedMs: 0, capped: false };
  }
  const raw = nowMs - clock.lastRealMs;
  const paid = raw > jumpMs ? Math.min(clock.rewindDebtMs, raw) : 0;
  const credited = raw - paid;
  const elapsedMs = Math.min(credited, maxElapsedMs);
  return {
    clock: { gameMs: clock.gameMs + elapsedMs, lastRealMs: nowMs, rewindDebtMs: clock.rewindDebtMs - paid },
    elapsedMs,
    capped: credited > maxElapsedMs,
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
