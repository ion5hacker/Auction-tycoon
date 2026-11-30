import { auctionById, balance, carById, rivals } from '../../data';
import type { AuctionHall } from '../../schemas/auctions';
import { createBuyers, createRivals } from '../bidding/npc';
import type { Lot } from '../lots/types';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { GameState } from '../state';

export interface RivalBid {
  /** 'npcN' или 'rival:<id>'. */
  id: string;
  amount: number;
}

/**
 * Закрытые заявки конкурентов на лот: те же покупатели и соперники, что и в живых торгах, но каждый подаёт
 * один раз цену ниже своего предела (в долях `tender.shade`), кратную шагу зала. Детерминированно от (сид, лот).
 */
export function competitorBids(state: GameState, lot: Lot, hall: AuctionHall): RivalBid[] {
  const rng = Rng.from(`${state.seed}:${lot.id}:tender`);
  const cfg = balance.bidding;
  const seats = createBuyers(lot, 0, lot.startPrice, rng, cfg);
  if (meetsRequires(state, balance.rivals.requires)) {
    const carClass = carById.get(lot.modelId)?.class ?? '';
    seats.push(...createRivals(lot, carClass, rivals, 0, lot.startPrice, rng, cfg, { base: balance.rivals.baseChance, favoriteMult: balance.rivals.favoriteMult }));
  }
  const { shade } = balance.tender;
  return seats
    .map((n) => ({ id: n.id, amount: Math.floor((n.limit * (shade.min + rng.float() * (shade.max - shade.min))) / hall.bidStep) * hall.bidStep }))
    .filter((b) => b.amount >= lot.startPrice)
    .sort((a, b) => b.amount - a.amount);
}

export type TenderOutcome =
  | { status: 'won'; price: number; leader: 'player' }
  | { status: 'lost' | 'reserve_not_met'; price: number; leader: string };

/** Итог лота: побеждает наивысшая заявка (первая цена, при равенстве выигрывает конкурент: он подал раньше); резерв не набран — лот не продан. */
export function tenderOutcome(state: GameState, lot: Lot, amount: number): TenderOutcome {
  const hall = auctionById.get(lot.hallId)!;
  const top = competitorBids(state, lot, hall)[0];
  const playerWins = !top || amount > top.amount;
  const price = playerWins ? amount : top!.amount;
  const leader = playerWins ? 'player' : top!.id;
  if (lot.reserve !== null && price < lot.reserve) return { status: 'reserve_not_met', price, leader } as TenderOutcome;
  return playerWins ? { status: 'won', price, leader: 'player' } : { status: 'lost', price, leader };
}
