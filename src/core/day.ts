import { balance } from '../data';
import { dayOf } from './clock';
import type { GameState } from './state';

/** Длина игрового дня, мс (`balance.dayLengthMinutes`). Единственное место, где она считается. */
export const DAY_MS = balance.dayLengthMinutes * 60_000;

/** Игровой день (с 0), в который попадает момент `gameMs`. */
export const dayAt = (gameMs: number): number => dayOf(gameMs, DAY_MS);

/** Текущий игровой день состояния. */
export const gameDay = (state: Pick<GameState, 'clock'>): number => dayAt(state.clock.gameMs);

/** Начало игрового дня `day`, игровые мс. */
export const dayStartMs = (day: number): number => day * DAY_MS;
