import { auctionById, balance } from '../../data';
import { hasStaff } from '../staff/effects';
import type { GameState } from '../state';
import type { BidderOrder } from './types';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
export const dayStartMs = (day: number): number => day * dayMs();
export const dayEndMs = (day: number): number => (day + 1) * dayMs();

/** Когда освободится «окно» торгов: когда закончился последний лот. */
export function slotFreeAtMs(state: GameState): number {
  let t = 0;
  for (const r of Object.values(state.bidding.results)) t = Math.max(t, r.endedAtMs);
  return t;
}

/** Время, с которого биддер мог бы начать это поручение: не раньше начала дня и конца прошлых торгов. */
export const startAtMs = (state: GameState, o: BidderOrder): number => Math.max(dayStartMs(o.lot.day), slotFreeAtMs(state));

/** Поручения по порядку: по номеру лота, затем по времени постановки. */
export const orderedOrders = (state: GameState): BidderOrder[] =>
  [...state.bidder.orders].sort((a, b) => a.lot.number - b.lot.number || a.placedAtMs - b.placedAtMs);

/**
 * Какое поручение пора исполнять (null — никакое): есть биддер, окно торгов свободно,
 * время старта уже наступило и укладывается в игровой день лота.
 */
export function dueBidderOrder(state: GameState): { order: BidderOrder; atMs: number } | null {
  if (state.bidding.session || !hasStaff(state, 'bidder')) return null;
  const order = orderedOrders(state)[0];
  if (!order || !auctionById.has(order.lot.hallId)) return null;
  const atMs = startAtMs(state, order);
  return atMs <= state.clock.gameMs && atMs < dayEndMs(order.lot.day) ? { order, atMs } : null;
}
