import { balance } from '../../data';
import { dayOf } from '../clock';
import type { GameState } from '../state';
import type { LotResult } from './types';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;

/**
 * Самый ранний игровой день, итоги которого ещё нужны: вчерашний (лист лота, сводка), а если в очереди биддера
 * осталось поручение на более ранний день — его день (по итогам считается, когда освободится окно торгов).
 */
export function resultsHorizonDay(state: GameState): number {
  let day = dayOf(state.clock.gameMs, dayMs()) - 1;
  for (const o of state.bidder.orders) day = Math.min(day, o.lot.day);
  return day;
}

/** Итог устарел: лот закончился раньше горизонта и переговоров по нему уже не будет. */
const stale = (r: LotResult, fromMs: number, now: number): boolean =>
  r.endedAtMs < fromMs && !(r.negotiation && r.negotiation.expiresAtMs > now);

/**
 * Убирает устаревшие итоги лотов, чтобы сейв не рос с каждым игровым днём.
 * Убирать нечего — возвращает то же состояние (без лишних перерисовок).
 */
export function pruneResults(state: GameState): GameState {
  const fromMs = resultsHorizonDay(state) * dayMs();
  const now = state.clock.gameMs;
  const entries = Object.entries(state.bidding.results);
  if (!entries.some(([, r]) => stale(r, fromMs, now))) return state;
  const results = Object.fromEntries(entries.filter(([, r]) => !stale(r, fromMs, now)));
  return { ...state, bidding: { ...state.bidding, results } };
}
