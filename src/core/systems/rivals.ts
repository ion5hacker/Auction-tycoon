import { rivalById } from '../../data';
import { rivalIdOf } from '../bidding/npc';
import type { GameEvent } from '../events';
import { noop, type System } from './types';

export type RivalAction = { type: 'rival.events'; events: readonly GameEvent[] };

/**
 * Счёт с соперниками. Роутер передаёт сюда события торгов: если лот закрылся за соперником
 * (`lot.closed` с лидером-соперником и ценой), ему засчитывается победа и потраченная сумма.
 */
export const rivalsSystem: System<RivalAction> = (state, action) => {
  if (action?.type !== 'rival.events') return noop(state);
  let rivals = state.rivals;
  for (const e of action.events) {
    if (e.type !== 'lot.closed') continue;
    const id = rivalIdOf(e.leader);
    if (!id || !rivalById.has(id) || e.status === 'unsold') continue;
    const cur = rivals[id] ?? { wins: 0, spent: 0 };
    rivals = { ...rivals, [id]: { wins: cur.wins + 1, spent: cur.spent + e.price } };
  }
  return rivals === state.rivals ? noop(state) : { state: { ...state, rivals }, events: [] };
};
