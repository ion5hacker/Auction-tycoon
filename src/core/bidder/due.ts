import { auctionById, balance } from '../../data';
import { hasStaff } from '../staff/effects';
import type { GameState } from '../state';
import type { BidderOrder } from './types';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
export const dayStartMs = (day: number): number => day * dayMs();
export const dayEndMs = (day: number): number => (day + 1) * dayMs();

/** Когда биддер освободился: когда закончился последний его лот (лоты игрока ему не мешают — торги параллельны). */
export function slotFreeAtMs(state: GameState): number {
  let t = 0;
  for (const r of Object.values(state.bidding.results)) if (r.by === 'bidder') t = Math.max(t, r.endedAtMs);
  return t;
}

/** Биддер сейчас ведёт свой лот (в шаге 2a — по одному за раз). */
export const bidderBusy = (state: GameState): boolean => state.bidding.sessions.some((s) => s.by === 'bidder');

/** Время, с которого биддер мог бы начать это поручение: не раньше начала дня и конца своих прошлых торгов. */
export const startAtMs = (state: GameState, o: BidderOrder): number => Math.max(dayStartMs(o.lot.day), slotFreeAtMs(state));

/** Поручения по порядку: по номеру лота, затем по времени постановки. */
export const orderedOrders = (state: GameState): BidderOrder[] =>
  [...state.bidder.orders].sort((a, b) => a.lot.number - b.lot.number || a.placedAtMs - b.placedAtMs);

/**
 * Какое поручение пора исполнять (null — никакое): есть биддер, он не ведёт другой лот,
 * время старта уже наступило и укладывается в игровой день лота.
 */
export function dueBidderOrder(state: GameState): { order: BidderOrder; atMs: number } | null {
  if (bidderBusy(state) || !hasStaff(state, 'bidder')) return null;
  const order = orderedOrders(state)[0];
  if (!order || !auctionById.has(order.lot.hallId)) return null;
  const atMs = startAtMs(state, order);
  return atMs <= state.clock.gameMs && atMs < dayEndMs(order.lot.day) ? { order, atMs } : null;
}
