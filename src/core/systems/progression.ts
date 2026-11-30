import type { GameEvent } from '../events';
import { levelForXp, xpFor } from '../progression/xp';
import { noop, type System } from './types';

/** Роутер передаёт сюда события других систем: прогрессия начисляет опыт и повышает уровень. */
export type ProgressionAction = { type: 'progress.events'; events: readonly GameEvent[] };

/**
 * Прогрессия: опыт за события (`lot.won`, `car.sold`) и уровни по `balance.xpCurve`.
 * Другие системы о ней не знают: они лишь сообщают о событиях.
 */
export const progressionSystem: System<ProgressionAction> = (state, action) => {
  if (action?.type !== 'progress.events') return noop(state);
  const gained = action.events.reduce((sum, e) => sum + xpFor(e), 0);
  if (gained === 0) return noop(state);
  const xp = state.xp + gained;
  const level = levelForXp(xp);
  const events: GameEvent[] = [];
  for (let l = state.level + 1; l <= level; l++) events.push({ type: 'level.up', level: l });
  return { state: { ...state, xp, level: Math.max(state.level, level) }, events };
};
