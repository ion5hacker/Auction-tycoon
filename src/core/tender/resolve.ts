import { auctionById, balance } from '../../data';
import type { AuctionHall } from '../../schemas/auctions';
import { rivalIdOf, seatBidders } from '../bidding/npc';
import type { Lot } from '../lots/types';
import { Rng } from '../rng';
import { roundDown } from '../round';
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
  const seats = seatBidders(state, lot, 0, rng);
  const { shade } = balance.tender;
  return seats
    .map((n) => ({ id: n.id, amount: roundDown(n.limit * (shade.min + rng.float() * (shade.max - shade.min)), hall.bidStep) }))
    .filter((b) => b.amount >= lot.startPrice)
    .sort((a, b) => b.amount - a.amount);
}

export type TenderOutcome =
  | { status: 'won'; price: number; leader: 'player'; beaten: string[] }
  | { status: 'lost' | 'reserve_not_met'; price: number; leader: string };

/** Итог лота: побеждает наивысшая заявка (первая цена, при равенстве выигрывает конкурент: он подал раньше); резерв не набран — лот не продан. */
export function tenderOutcome(state: GameState, lot: Lot, amount: number): TenderOutcome {
  const hall = auctionById.get(lot.hallId)!;
  const bids = competitorBids(state, lot, hall);
  const top = bids[0];
  const playerWins = !top || amount > top.amount;
  const price = playerWins ? amount : top!.amount;
  const leader = playerWins ? 'player' : top!.id;
  if (lot.reserve !== null && price < lot.reserve) return { status: 'reserve_not_met', price, leader } as TenderOutcome;
  if (!playerWins) return { status: 'lost', price, leader };
  // Обойдённые соперники: подали заявку (она не ниже стартовой цены), но ниже игрока.
  const beaten = bids.flatMap((b) => rivalIdOf(b.id) ?? []);
  return { status: 'won', price, leader: 'player', beaten };
}
