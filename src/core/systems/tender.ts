import { auctionById, balance } from '../../data';
import type { AuctionHall } from '../../schemas/auctions';
import { availableMoney, costParamsFor, purchaseCost } from '../bidding/cost';
import type { GameEvent } from '../events';
import { accreditationSuspended } from '../loans/info';
import type { Lot } from '../lots/types';
import type { GameState } from '../state';
import { tenderOutcome } from '../tender/resolve';
import { hallClosed } from '../worldEvents/info';
import { noop, type System } from './types';
import { dayStartMs, gameDay } from '../day';

export type TenderAction =
  | { type: 'tender.bid'; lot: Lot; hall: AuctionHall; amount: number }
  | { type: 'tender.cancel'; lotId: string }
  | { type: 'tender.tick' };

export type TenderBlock = 'no_hall' | 'not_joined' | 'closed' | 'suspended' | 'day' | 'taken' | 'step' | 'low' | 'full' | 'funds';


/** Почему заявку нельзя подать (null — можно). Для UI и системы. Замена своей заявки на тот же лот — разрешена. */
export function tenderBlock(state: GameState, lot: Lot, hall: AuctionHall | undefined, amount: number): TenderBlock | null {
  if (!hall || hall.mode !== 'tender' || lot.hallId !== hall.id) return 'no_hall';
  if (!state.halls.joined.includes(hall.id)) return 'not_joined';
  if (hallClosed(state, hall.id)) return 'closed';
  if (accreditationSuspended(state)) return 'suspended';
  if (lot.day !== gameDay(state)) return 'day';
  if (state.bidding.results[lot.id]) return 'taken';
  const mine = state.tenders.bids.find((b) => b.lot.id === lot.id);
  if (!mine && state.tenders.bids.length >= balance.tender.maxBids) return 'full';
  if (!Number.isInteger(amount) || amount % hall.bidStep !== 0) return 'step';
  if (amount < lot.startPrice) return 'low';
  if (purchaseCost(amount, costParamsFor(hall, state)) > availableMoney(state) + (mine?.cost ?? 0)) return 'funds';
  return null;
}

/**
 * Тендерные залы: игрок подаёт закрытую заявку (одну цену на лот, можно заменить или отозвать до конца дня);
 * когда день торгов кончился, заявки разбираются: побеждает наивысшая, платится своя цена. Победа — обычная покупка
 * (`lot.won`, оплата и склад общие с живыми торгами), поражение и непроданный лот — запись в итогах.
 */
export const tenderSystem: System<TenderAction> = (state, action) => {
  switch (action?.type) {
    case 'tender.bid': {
      const hall = auctionById.get(action.hall.id);
      if (tenderBlock(state, action.lot, hall, action.amount)) return noop(state);
      const costs = costParamsFor(hall!, state);
      const bid = { lot: action.lot, amount: action.amount, cost: purchaseCost(action.amount, costs), costs, placedAtMs: state.clock.gameMs };
      const rest = state.tenders.bids.filter((b) => b.lot.id !== action.lot.id);
      return { state: { ...state, tenders: { bids: [...rest, bid] } }, events: [{ type: 'tender.placed', lotId: action.lot.id, amount: action.amount }] };
    }

    case 'tender.cancel': {
      const rest = state.tenders.bids.filter((b) => b.lot.id !== action.lotId);
      return rest.length === state.tenders.bids.length ? noop(state) : { state: { ...state, tenders: { bids: rest } }, events: [] };
    }

    case 'tender.tick': {
      const day = gameDay(state);
      const due = state.tenders.bids.filter((b) => b.lot.day < day).sort((a, b) => a.lot.day - b.lot.day || a.lot.number - b.lot.number);
      if (due.length === 0) return noop(state);
      let s = state;
      const events: GameEvent[] = [];
      for (const bid of due) {
        const out = tenderOutcome(s, bid.lot, bid.amount);
        const endedAtMs = dayStartMs(bid.lot.day + 1);
        const results = { ...s.bidding.results, [bid.lot.id]: { status: out.status, by: 'player' as const, price: out.price, leader: out.leader, endedAtMs } };
        const purchases = out.status === 'won' ? [...s.purchases, { lot: bid.lot, price: out.price, cost: purchaseCost(out.price, bid.costs), wonAtMs: endedAtMs }] : s.purchases;
        s = { ...s, purchases, bidding: { ...s.bidding, results }, tenders: { bids: s.tenders.bids.filter((b) => b.lot.id !== bid.lot.id) } };
        events.push({ type: 'lot.closed', lotId: bid.lot.id, status: out.status, leader: out.leader, price: out.price });
        if (out.status === 'won') {
          events.push({ type: 'lot.won', lotId: bid.lot.id, modelId: bid.lot.modelId, price: out.price });
          for (const rivalId of out.beaten) events.push({ type: 'rival.beaten', rivalId, lotId: bid.lot.id, price: out.price });
        }
      }
      return { state: s, events };
    }
  }
  return noop(state);
};
