import { balance } from '../../data';
import type { ClockState } from '../clock';
import { dayAt } from '../day';
import type { GameEvent } from '../events';
import { applyAction, tickAll } from '../game';
import type { GameState } from '../state';
import type { SystemResult } from '../systems/types';

/** Самый длинный шаг догона, игровые мс (`balance.catchUpStepMinutes`). */
export const CATCH_UP_STEP_MS = balance.catchUpStepMinutes * 60_000;

/**
 * Двигает игру к часам `clock`. Короткий шаг — один тик; длинный (офлайн, фон) — тиками не длиннее `CATCH_UP_STEP_MS`:
 * догон проходит те же игровые минуты, что и открытая игра. Без шагов штат работал бы один раз в конце догона, а зарплаты,
 * аренда и хранение списывались бы за все дни, — «руки прочь» разорял бы игрока, пока его нет.
 * Заказы и мировые события, как и при прыжке, разыгрываются только на день возвращения: пропущенные дни их не дают
 * (заказ, которого игрок не видел, просрочился бы и стоил доверия; событие без шанса ответить на него — тоже).
 */
export function advanceTo(state: GameState, clock: ClockState): SystemResult {
  const from = state.clock.gameMs;
  const to = clock.gameMs;
  if (to - from <= CATCH_UP_STEP_MS) return tickAll({ ...state, clock });
  const skipThrough = dayAt(to) - 1;
  let s = applyAction(state, { type: 'order.skip', throughDay: skipThrough }).state;
  s = applyAction(s, { type: 'event.skip', throughDay: skipThrough }).state;
  const events: GameEvent[] = [];
  for (let at = from + CATCH_UP_STEP_MS; at < to; at += CATCH_UP_STEP_MS) {
    const r = tickAll({ ...s, clock: { ...clock, gameMs: at } });
    s = r.state;
    events.push(...r.events);
  }
  const last = tickAll({ ...s, clock });
  events.push(...last.events);
  return { state: last.state, events };
}
