import type { Balance } from '../../schemas/balance';
import type { Rng } from '../rng';
import type { Lot } from '../lots/types';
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

/** После чьей-то ставки в момент t: все, кроме ставившего, планируют ответ (если лимит позволяет). */
export function rescheduleBuyers(npcs: Npc[], bidderId: string, t: number, nextAmount: number, rng: Rng, cfg: Cfg): Npc[] {
  return npcs.map((n) => ({
    ...n,
    nextBidAt: n.id === bidderId || n.limit < nextAmount ? null : t + reactionDelay(n.aggression, rng, cfg),
  }));
}
