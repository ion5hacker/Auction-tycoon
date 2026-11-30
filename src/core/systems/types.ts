import type { GameEvent } from '../events';
import type { GameState } from '../state';

export interface SystemResult {
  state: GameState;
  events: GameEvent[];
}

/** Система: чистая функция (state, action) → { state, events }. Других систем не импортирует. */
export type System<A = unknown> = (state: GameState, action: A) => SystemResult;

export const noop = (state: GameState): SystemResult => ({ state, events: [] });
