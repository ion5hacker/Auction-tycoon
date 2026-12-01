import { balance as defaultBalance } from '../../data';
import type { AuctionHall } from '../../schemas/auctions';
import type { Balance } from '../../schemas/balance';
import { statMod } from '../effects';
import type { GameState } from '../state';
import type { CostParams, LiveSession } from './types';

/** Посредник нужен, пока нет собственной аккредитации (ранг 3 по PLAN). */
export function costParamsFor(hall: AuctionHall, state: GameState, b: Balance = defaultBalance): CostParams {
  const fee = statMod(state, 'auctionFee');
  return {
    flat: Math.round(hall.buyerFeeFlat * fee),
    rate: hall.buyerFeeRate * fee,
    recycle: hall.recycleFee,
    commission: state.rank < 3 ? b.intermediaryCommissionRate : 0,
  };
}

/** Полная стоимость покупки: ставка + аукционный сбор + рисайкл + комиссия посредника. */
export function purchaseCost(price: number, c: CostParams): number {
  return price + c.flat + Math.round(price * c.rate) + c.recycle + Math.round(price * c.commission);
}

/** Торги по лоту, если идут. */
export const sessionFor = (state: GameState, lotId: string): LiveSession | undefined => state.bidding.sessions.find((s) => s.lot.id === lotId);

/** Сколько держат ставки, в которых игрок сейчас лидирует (кроме лота `exceptLotId`): выиграет — придётся платить. */
export function leadingCommitment(state: GameState, exceptLotId?: string): number {
  let sum = 0;
  for (const s of state.bidding.sessions) if (s.leader === 'player' && s.lot.id !== exceptLotId) sum += purchaseCost(s.price, s.costs);
  return sum;
}

/**
 * Деньги, не занятые неоплаченными покупками, заявками тендера и лидирующими ставками в идущих торгах.
 * `exceptLotId` — не считать ставку в этом лоте (её заменит новая ставка в нём же).
 */
export function availableMoney(state: GameState, exceptLotId?: string): number {
  const unpaid = state.purchases.reduce((s, p) => s + p.cost, 0);
  const tendered = state.tenders.bids.reduce((s, b) => s + b.cost, 0); // заявки тендера держат деньги до итогов
  return state.money - unpaid - tendered - leadingCommitment(state, exceptLotId);
}

/** Сумма следующей ставки: старт, если ставок нет, иначе цена + шаг. */
export function nextBidAmount(s: Pick<LiveSession, 'leader' | 'price' | 'bidStep' | 'lot'>): number {
  return s.leader === null ? s.lot.startPrice : s.price + s.bidStep;
}

export type BidBlock = 'no_session' | 'ended' | 'dropped' | 'leading' | 'funds';

/** Может ли игрок поставить сейчас в торгах по лоту: сумма ставки и причина отказа (для UI и для системы). */
export function bidStatus(state: GameState, lotId: string): { amount: number; blocked: BidBlock | null } {
  const s = sessionFor(state, lotId);
  if (!s) return { amount: 0, blocked: 'no_session' };
  const amount = nextBidAmount(s);
  if (state.clock.gameMs >= s.endsAtMs) return { amount, blocked: 'ended' };
  if (s.dropped) return { amount, blocked: 'dropped' };
  if (s.leader === 'player') return { amount, blocked: 'leading' };
  if (purchaseCost(amount, s.costs) > availableMoney(state, lotId)) return { amount, blocked: 'funds' };
  return { amount, blocked: null };
}

/** Наибольшая ставка, полная стоимость которой не превышает `available`. 0 — не по карману ничего. */
export function maxAffordablePrice(available: number, c: CostParams): number {
  let p = Math.floor((available - c.flat - c.recycle) / (1 + c.rate + c.commission));
  while (p > 0 && purchaseCost(p, c) > available) p--; // поправка на округления: вниз…
  while (purchaseCost(p + 1, c) <= available) p++; // …и вверх
  return Math.max(0, p);
}
