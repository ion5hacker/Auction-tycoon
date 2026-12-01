import { balance, carById, rivals } from '../../data';
import type { Balance } from '../../schemas/balance';
import type { Rival } from '../../schemas/rivals';
import type { Lot } from '../lots/types';
import { huntedModels, rivalStat, rivalsOpen } from '../rivals/info';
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

/** Что соперник знает о лоте: сколько у него в кошельке и охотится ли он на эту модель. */
export interface RivalSeatInfo {
  budget: number;
  hunted: boolean;
}

/**
 * Соперники за столом: каждый садится с шансом `baseChance` (на любимых классах — в `favoriteMult` раз чаще,
 * на модели, за которой охотится, — ещё в `hunt.chanceMult`). Лимит — верхняя граница обычных покупателей плюс надбавка
 * соперника (и охоты), но не больше кошелька; кошелёк меньше стартовой цены — за стол не садится.
 * Жребий и задержка реакции тянутся всегда, пустой кошелёк не сдвигает ГСЧ для остальных.
 * Вызывается после `createBuyers` на том же ГСЧ.
 */
export function createRivals(lot: Lot, carClass: string, rivals: readonly Rival[], info: (r: Rival) => RivalSeatInfo, startMs: number, firstAmount: number, rng: Rng, cfg: Cfg): Npc[] {
  const { baseChance, favoriteMult, hunt } = balance.rivals;
  const seats: Npc[] = [];
  for (const r of rivals) {
    const { budget, hunted } = info(r);
    const p = Math.min(1, baseChance * (r.favoriteClasses.includes(carClass) ? favoriteMult : 1) * (hunted ? hunt.chanceMult : 1));
    if (rng.float() >= p) continue;
    const delay = reactionDelay(r.aggression, rng, cfg);
    if (budget < firstAmount) continue;
    const limit = Math.min(budget, Math.round(lot.marketPrice * (cfg.limitShare.max + r.limitBonus + (hunted ? hunt.limitBonus : 0))));
    const nextBidAt = limit >= firstAmount ? startMs + delay : null;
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
  if (rivalsOpen(state)) {
    const carClass = carById.get(lot.modelId)?.class ?? '';
    const hunted = huntedModels(state.rivals).includes(lot.modelId);
    seats.push(...createRivals(lot, carClass, rivals, (r) => ({ budget: rivalStat(state, r).budget, hunted }), startMs, lot.startPrice, rng, cfg));
  }
  return seats;
}

/** Соперники, которые торговались за лот (сели за стол и их предел не ниже стартовой цены). */
export const contestingRivals = (npcs: readonly Npc[], startPrice: number): string[] =>
  npcs.flatMap((n) => {
    const id = rivalIdOf(n.id);
    return id && n.limit >= startPrice ? [id] : [];
  });

/** После чьей-то ставки в момент t: все, кроме ставившего, планируют ответ (если лимит позволяет). */
export function rescheduleBuyers(npcs: Npc[], bidderId: string, t: number, nextAmount: number, rng: Rng, cfg: Cfg): Npc[] {
  return npcs.map((n) => ({
    ...n,
    nextBidAt: n.id === bidderId || n.limit < nextAmount ? null : t + reactionDelay(n.aggression, rng, cfg),
  }));
}
