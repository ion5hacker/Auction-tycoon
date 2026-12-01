import { auctionById, balance } from '../../data';
import { dayEndMs, startAtMs } from '../bidder/due';
import type { BidderOrder } from '../bidder/types';
import type { GameEvent } from '../events';
import type { Lot } from '../lots/types';
import { accreditationSuspended } from '../loans/info';
import { bidderCapacity } from '../staff/effects';
import type { GameState } from '../state';
import { noop, type System } from './types';
import { gameDay } from '../day';

export type BidderAction =
  | { type: 'bidder.place'; lot: Lot; limit: number }
  | { type: 'bidder.cancel'; lotId: string }
  /** Исполненное роутером поручение снимается с очереди. */
  | { type: 'bidder.take'; lotId: string }
  /** Торги по поручению не начались (зал закрыт, аккредитация приостановлена): поручение снимается с причиной. */
  | { type: 'bidder.fail'; lotId: string }
  | { type: 'bidder.tick' };

export type PlaceBlock = 'tender' | 'suspended' | 'no_bidder' | 'full' | 'taken' | 'day' | 'low' | 'step';


/** Почему поручение нельзя поставить (null — можно). Для UI и системы. */
export function placeBlock(state: GameState, lot: Lot, limit: number): PlaceBlock | null {
  const hall = auctionById.get(lot.hallId);
  if (hall?.mode === 'tender') return 'tender';
  if (accreditationSuspended(state)) return 'suspended';
  if (bidderCapacity(state) === 0 || !hall) return 'no_bidder';
  if (state.bidder.orders.length >= balance.bidder.maxOrders) return 'full';
  const busy = state.bidding.sessions.some((s) => s.lot.id === lot.id);
  if (busy || state.bidding.results[lot.id] || state.bidder.orders.some((o) => o.lot.id === lot.id)) return 'taken';
  const today = gameDay(state);
  if (lot.day < today || lot.day > today + balance.bidder.daysAhead) return 'day';
  if (!Number.isInteger(limit) || limit % hall.bidStep !== 0) return 'step';
  if (limit < lot.startPrice) return 'low';
  return null;
}

/**
 * Биддер: очередь поручений. Сама система только ведёт очередь (поставить, снять, убрать просроченные);
 * запуск торгов делает роутер game.ts через действие `bid.start` — системы друг друга не вызывают.
 */
export const bidderSystem: System<BidderAction> = (state, action) => {
  switch (action?.type) {
    case 'bidder.place': {
      if (placeBlock(state, action.lot, action.limit)) return noop(state);
      const order: BidderOrder = { lot: action.lot, limit: action.limit, placedAtMs: state.clock.gameMs };
      return { state: { ...state, bidder: { orders: [...state.bidder.orders, order] } }, events: [] };
    }
    case 'bidder.cancel':
    case 'bidder.take':
    case 'bidder.fail': {
      const taken = state.bidder.orders.find((o) => o.lot.id === action.lotId);
      if (!taken) return noop(state);
      const rest = state.bidder.orders.filter((o) => o !== taken);
      const { id } = taken.lot;
      const { day } = taken.lot;
      const events: GameEvent[] =
        action.type === 'bidder.take' ? [{ type: 'bidder.took', lotId: id, day }] : action.type === 'bidder.fail' ? [{ type: 'bidder.dropped', lotId: id, reason: 'closed', day }] : [];
      return { state: { ...state, bidder: { orders: rest } }, events };
    }
    case 'bidder.tick': {
      const events: GameEvent[] = [];
      const bidder = bidderCapacity(state) > 0;
      // Лот уже закрыт или его торгует сам игрок — поручение снимается.
      const taken = (o: BidderOrder) => Boolean(state.bidding.results[o.lot.id]) || state.bidding.sessions.some((s) => s.lot.id === o.lot.id);
      const keep = state.bidder.orders.filter((o) => {
        const over = startAtMs(state, o) >= dayEndMs(o.lot.day) || (!bidder && state.clock.gameMs >= dayEndMs(o.lot.day));
        if (over || taken(o)) events.push({ type: 'bidder.dropped', lotId: o.lot.id, reason: over ? 'day_over' : 'taken', day: o.lot.day });
        return !over && !taken(o);
      });
      return keep.length === state.bidder.orders.length ? noop(state) : { state: { ...state, bidder: { orders: keep } }, events };
    }
  }
  return noop(state);
};
