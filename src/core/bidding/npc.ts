import { balance, carById, rivals } from '../../data';
import type { Balance } from '../../schemas/balance';
import type { Rival } from '../../schemas/rivals';
import type { Lot } from '../lots/types';
import { meetsRequires } from '../requires';
import type { Rng } from '../rng';
import type { GameState } from '../state';
import type { Npc } from './types';

type Cfg = Balance['bidding'];

/** Задержка реакции: агрессивные быстрее, плюс случайный разброс. */
export function reactionDelay(aggression: number, rng: Rng, cfg: Cfg): number {
  const base = cfg.reactionMs.max - (cfg.reactionMs.max - cfg.reactionMs.min) * aggression;
  return Math.max(1, Math.round(base * (1 + (rng.float() * 2 - 1) * cfg.reactionJitter)));
}

/** Покупатели лота: число, лимиты вокруг реальной цены, характер. */
export function createBuyers(lot: Lot, startMs: number, firstAmount: number, rng: Rng, cfg: Cfg): Npc[] {
  const count = rng.int(cfg.npcCount.min, cfg.npcCount.max);
  return Array.from({ length: count }, (_, i) => {
    const aggression = rng.float();
    const limit = Math.round(lot.marketPrice * (cfg.limitShare.min + rng.float() * (cfg.limitShare.max - cfg.limitShare.min)));
    const nextBidAt = limit >= firstAmount ? startMs + reactionDelay(aggression, rng, cfg) : null;
    return { id: `npc${i + 1}`, limit, aggression, nextBidAt };
  });
}

/** Идентификатор покупателя-соперника в торгах. */
export const rivalSeat = (rivalId: string): string => `rival:${rivalId}`;
export const rivalIdOf = (seat: string | null): string | null => (seat?.startsWith('rival:') ? seat.slice(6) : null);

/**
 * Соперники за столом: каждый садится с шансом `baseChance` (на любимых классах — в `favoriteMult` раз чаще).
 * Лимит — верхняя граница обычных покупателей плюс надбавка соперника. Вызывается после `createBuyers` на том же ГСЧ.
 */
export function createRivals(lot: Lot, carClass: string, rivals: readonly Rival[], startMs: number, firstAmount: number, rng: Rng, cfg: Cfg, chance: { base: number; favoriteMult: number }): Npc[] {
  const seats: Npc[] = [];
  for (const r of rivals) {
    const p = Math.min(1, chance.base * (r.favoriteClasses.includes(carClass) ? chance.favoriteMult : 1));
    if (rng.float() >= p) continue;
    const limit = Math.round(lot.marketPrice * (cfg.limitShare.max + r.limitBonus));
    const nextBidAt = limit >= firstAmount ? startMs + reactionDelay(r.aggression, rng, cfg) : null;
    seats.push({ id: rivalSeat(r.id), limit, aggression: r.aggression, nextBidAt });
  }
  return seats;
}

/**
 * Стол торгов лота: обычные покупатели, а когда соперники открыты (`balance.rivals.requires`) — и они.
 * Общий для живых торгов и тендера: тот же ГСЧ в том же порядке даёт тех же людей с теми же пределами.
 */
export function seatBidders(state: GameState, lot: Lot, startMs: number, rng: Rng): Npc[] {
  const cfg = balance.bidding;
  const seats = createBuyers(lot, startMs, lot.startPrice, rng, cfg);
  if (meetsRequires(state, balance.rivals.requires)) {
    const carClass = carById.get(lot.modelId)?.class ?? '';
    seats.push(...createRivals(lot, carClass, rivals, startMs, lot.startPrice, rng, cfg, { base: balance.rivals.baseChance, favoriteMult: balance.rivals.favoriteMult }));
  }
  return seats;
}

/** После чьей-то ставки в момент t: все, кроме ставившего, планируют ответ (если лимит позволяет). */
export function rescheduleBuyers(npcs: Npc[], bidderId: string, t: number, nextAmount: number, rng: Rng, cfg: Cfg): Npc[] {
  return npcs.map((n) => ({
    ...n,
    nextBidAt: n.id === bidderId || n.limit < nextAmount ? null : t + reactionDelay(n.aggression, rng, cfg),
  }));
}
