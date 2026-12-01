import { auctionById, balance } from '../../data';
import { bidderCapacity } from '../staff/effects';
import type { GameState } from '../state';
import type { BidderOrder } from './types';

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
export const dayStartMs = (day: number): number => day * dayMs();
export const dayEndMs = (day: number): number => (day + 1) * dayMs();

/**
 * Когда освободилась «дорожка» биддеров (их лотов сразу — `bidderCapacity`): k-е по позднести окончание среди
 * его лотов (закончившихся и идущих). Лотов меньше k — дорожка свободна с начала. Лоты игрока биддерам не мешают.
 */
export function slotFreeAtMs(state: GameState, capacity: number = Math.max(1, bidderCapacity(state))): number {
  const ends: number[] = [];
  for (const r of Object.values(state.bidding.results)) if (r.by === 'bidder') ends.push(r.endedAtMs);
  for (const s of state.bidding.sessions) if (s.by === 'bidder') ends.push(s.endsAtMs);
  ends.sort((a, b) => b - a);
  return ends[capacity - 1] ?? 0;
}

/** Все биддеры заняты: идущих лотов по поручениям столько, сколько они ведут одновременно. */
export const bidderBusy = (state: GameState): boolean =>
  state.bidding.sessions.filter((s) => s.by === 'bidder').length >= bidderCapacity(state);

/** Время, с которого биддер мог бы начать это поручение: не раньше начала дня и освобождения дорожки. */
export const startAtMs = (state: GameState, o: BidderOrder): number => Math.max(dayStartMs(o.lot.day), slotFreeAtMs(state));

/** Поручения по порядку: по номеру лота, затем по времени постановки. */
export const orderedOrders = (state: GameState): BidderOrder[] =>
  [...state.bidder.orders].sort((a, b) => a.lot.number - b.lot.number || a.placedAtMs - b.placedAtMs);

/**
 * Какое поручение пора исполнять (null — никакое): есть свободный биддер,
 * время старта уже наступило и укладывается в игровой день лота.
 */
export function dueBidderOrder(state: GameState): { order: BidderOrder; atMs: number } | null {
  if (bidderCapacity(state) === 0 || bidderBusy(state)) return null;
  const order = orderedOrders(state)[0];
  if (!order || !auctionById.has(order.lot.hallId)) return null;
  const atMs = startAtMs(state, order);
  return atMs <= state.clock.gameMs && atMs < dayEndMs(order.lot.day) ? { order, atMs } : null;
}
