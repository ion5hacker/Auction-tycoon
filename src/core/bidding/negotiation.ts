import { balance } from '../../data';
import { accreditationSuspended } from '../loans/info';
import { statMod } from '../effects';
import { Rng } from '../rng';
import type { GameState } from '../state';
import type { SystemResult } from '../systems/types';
import { availableMoney, purchaseCost } from './cost';
import type { LotResult, Negotiation } from './types';

export type NegotiationAction =
  | { type: 'neg.offer'; lotId: string; offer: number }
  | { type: 'neg.accept'; lotId: string };

const cfg = balance.negotiation;

/** Переговоры возможны по лотам с резервом, которые не продались, если лидером был игрок или никто. */
export function isNegotiable(status: LotResult['status'], leader: string | null, reserve: number | null): boolean {
  return reserve !== null && (status === 'unsold' || status === 'reserve_not_met') && (leader === null || leader === 'player');
}

const roundUp = (v: number, step: number) => Math.ceil(v / step) * step;

/** Меньше этой суммы предлагать нельзя: не ниже старта и не ниже уже сделанной ставки. */
export const minOffer = (r: LotResult & { negotiation: Negotiation }): number => Math.max(r.negotiation.lot.startPrice, r.price);

export type OfferBlock = 'suspended' | 'none' | 'expired' | 'rounds' | 'step' | 'low' | 'funds';
export type AcceptBlock = 'none' | 'expired' | 'no_counter' | 'funds';

function open(state: GameState, lotId: string) {
  const r = state.bidding.results[lotId];
  return r?.negotiation ? (r as LotResult & { negotiation: Negotiation }) : null;
}

/** Почему предложение невозможно (null — можно). Используется и системой, и UI. */
export function offerBlock(state: GameState, lotId: string, offer: number): OfferBlock | null {
  const r = open(state, lotId);
  if (!r) return 'none';
  if (accreditationSuspended(state)) return 'suspended';
  const n = r.negotiation;
  if (state.clock.gameMs >= n.expiresAtMs) return 'expired';
  if (n.roundsLeft <= 0) return 'rounds';
  if (!Number.isInteger(offer) || offer % n.bidStep !== 0) return 'step';
  if (offer < minOffer(r)) return 'low';
  if (purchaseCost(offer, n.costs) > availableMoney(state)) return 'funds';
  return null;
}

export function acceptBlock(state: GameState, lotId: string): AcceptBlock | null {
  const r = open(state, lotId);
  if (!r) return 'none';
  const n = r.negotiation;
  if (state.clock.gameMs >= n.expiresAtMs) return 'expired';
  if (n.counter === null) return 'no_counter';
  if (purchaseCost(n.counter, n.costs) > availableMoney(state)) return 'funds';
  return null;
}

/** Сделка: машина в покупки, лот становится «куплен». */
function deal(state: GameState, r: LotResult & { negotiation: Negotiation }, price: number): SystemResult {
  const n = r.negotiation;
  const now = state.clock.gameMs;
  const won: LotResult = { status: 'won', price, leader: 'player', endedAtMs: now };
  return {
    state: {
      ...state,
      purchases: [...state.purchases, { lot: n.lot, price, cost: purchaseCost(price, n.costs), paid: false, wonAtMs: now }],
      bidding: { ...state.bidding, results: { ...state.bidding.results, [n.lot.id]: won } },
    },
    events: [{ type: 'lot.won', lotId: n.lot.id, price }],
  };
}

/** Шанс согласия растёт линейно от lowballShare·резерв (0%) до резерва (100%). */
export function acceptChance(offer: number, reserve: number, mod = 1): number {
  return Math.min(1, Math.max(0, ((offer / reserve - cfg.lowballShare) / (1 - cfg.lowballShare)) * mod));
}

export function negotiate(state: GameState, action: NegotiationAction): SystemResult {
  const unchanged = { state, events: [] };
  const r = open(state, action.lotId);
  if (!r) return unchanged;
  const n = r.negotiation;

  if (action.type === 'neg.accept') return acceptBlock(state, action.lotId) ? unchanged : deal(state, r, n.counter!);

  if (offerBlock(state, action.lotId, action.offer)) return unchanged;
  const reserve = n.lot.reserve!;
  if (action.offer >= reserve) return deal(state, r, action.offer);

  const rng = new Rng(n.rng);
  if (rng.float() < acceptChance(action.offer, reserve, statMod(state, 'negotiationChance'))) return deal(state, r, action.offer);

  // Отказ: раунд потрачен, продавец называет встречную цену (не ниже резерва и не выше прежней встречной).
  const fresh = roundUp(reserve * (1 + rng.float() * cfg.counterMargin), n.bidStep);
  const counter = Math.max(action.offer + n.bidStep, n.counter === null ? fresh : Math.min(fresh, n.counter), reserve);
  const next: Negotiation = { ...n, roundsLeft: n.roundsLeft - 1, counter, rng: rng.state };
  return {
    state: { ...state, bidding: { ...state.bidding, results: { ...state.bidding.results, [n.lot.id]: { ...r, negotiation: next } } } },
    events: [],
  };
}
