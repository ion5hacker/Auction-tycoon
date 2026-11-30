import { biddingSystem, type BiddingAction } from './systems/bidding';
import { staffSystem, type StaffAction } from './systems/staff';
import { dealersSystem, type DealerAction } from './systems/dealers';
import { financeSystem, type FinanceAction } from './systems/finance';
import { logisticsSystem, type LogisticsAction } from './systems/logistics';
import type { GameEvent } from './events';
import type { GameState } from './state';
import type { SystemResult } from './systems/types';

export type GameAction = BiddingAction | FinanceAction | LogisticsAction | DealerAction | StaffAction;

/** Маршрутизация действия в систему по префиксу типа. Системы друг друга не знают. */
export function applyAction(state: GameState, action: GameAction): SystemResult {
  const type = (action as { type?: string } | null)?.type ?? '';
  if (type.startsWith('bid.') || type.startsWith('neg.')) return biddingSystem(state, action as BiddingAction);
  if (type.startsWith('pay.')) return financeSystem(state, action as FinanceAction);
  if (type.startsWith('ship.')) return logisticsSystem(state, action as LogisticsAction);
  if (type.startsWith('sale.')) return dealersSystem(state, action as DealerAction);
  if (type.startsWith('staff.')) return staffSystem(state, action as StaffAction);
  return { state, events: [] };
}

/** Один шаг игрового времени: торги и доставка догоняют `state.clock.gameMs`. */
export function tickAll(state: GameState): SystemResult {
  const events: GameEvent[] = [];
  let s = state;
  for (const action of [{ type: 'bid.tick' }, { type: 'ship.tick' }, { type: 'sale.tick' }, { type: 'staff.tick' }] as GameAction[]) {
    const r = applyAction(s, action);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}
