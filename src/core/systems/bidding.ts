import { balance } from '../../data';
import type { AuctionHall } from '../../schemas/auctions';
import { bidStatus, costParamsFor, nextBidAmount, purchaseCost } from '../bidding/cost';
import { createBuyers, rescheduleBuyers } from '../bidding/npc';
import type { LiveSession, LotResult } from '../bidding/types';
import type { GameEvent } from '../events';
import type { Lot } from '../lots/types';
import { Rng, seedToState } from '../rng';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type BiddingAction =
  | { type: 'bid.start'; lot: Lot; hall: AuctionHall }
  | { type: 'bid.place' }
  | { type: 'bid.tick' };

const cfg = balance.bidding;

/** Применяет ставку bidderId в момент t: цена, лидер, дедлайн, ответы NPC. */
function applyBid(s: LiveSession, bidderId: string, t: number, rng: Rng): LiveSession {
  const price = nextBidAmount(s);
  const next = { ...s, price, leader: bidderId, bids: s.bids + 1, endsAtMs: Math.max(s.endsAtMs, t + s.resetMs) };
  return { ...next, npcs: rescheduleBuyers(s.npcs, bidderId, t, nextBidAmount(next), rng, cfg) };
}

/**
 * Прогоняет ставки NPC до `now` в хронологическом порядке. Результат не зависит от частоты вызовов:
 * все случайные решения берутся из session.rng строго по порядку событий.
 */
function runNpcs(session: LiveSession, now: number): LiveSession {
  let s = session;
  const rng = new Rng(s.rng);
  for (;;) {
    let next = null as LiveSession['npcs'][number] | null;
    for (const n of s.npcs) {
      if (n.nextBidAt !== null && (next === null || n.nextBidAt < next.nextBidAt!)) next = n;
    }
    if (!next || next.nextBidAt! > now || next.nextBidAt! >= s.endsAtMs) break;
    const t = next.nextBidAt!;
    if (next.limit < nextBidAmount(s)) {
      s = { ...s, npcs: s.npcs.map((n) => (n.id === next!.id ? { ...n, nextBidAt: null } : n)) };
      continue;
    }
    s = applyBid(s, next.id, t, rng);
  }
  return s === session ? session : { ...s, rng: rng.state };
}

/** Закрывает торги: исход лота, покупка при победе, события. */
function finish(state: GameState, s: LiveSession): SystemResult {
  const { lot } = s;
  const reserveMet = lot.reserve === null || s.price >= lot.reserve;
  const status: LotResult['status'] =
    s.leader === null ? 'unsold' : !reserveMet ? 'reserve_not_met' : s.leader === 'player' ? 'won' : 'lost';
  const result: LotResult = { status, price: s.leader === null ? 0 : s.price, leader: s.leader, endedAtMs: s.endsAtMs };
  const events: GameEvent[] = [{ type: 'lot.closed', lotId: lot.id, status }];
  const purchases = [...state.purchases];
  if (status === 'won') {
    purchases.push({ lot, price: s.price, cost: purchaseCost(s.price, s.costs), paid: false, wonAtMs: s.endsAtMs });
    events.push({ type: 'lot.won', lotId: lot.id, price: s.price });
  }
  return {
    state: { ...state, purchases, bidding: { session: null, results: { ...state.bidding.results, [lot.id]: result } } },
    events,
  };
}

function tick(state: GameState): SystemResult {
  const session = state.bidding.session;
  if (!session) return { state, events: [] };
  const now = state.clock.gameMs;
  const advanced = runNpcs(session, now);
  if (now >= advanced.endsAtMs) return finish(state, advanced);
  if (advanced === session) return { state, events: [] };
  return { state: { ...state, bidding: { ...state.bidding, session: advanced } }, events: [] };
}

function start(state: GameState, lot: Lot, hall: AuctionHall): SystemResult {
  if (state.bidding.session || state.bidding.results[lot.id] || lot.hallId !== hall.id) return { state, events: [] };
  const now = state.clock.gameMs;
  const rng = new Rng(seedToState(`${state.seed}:${lot.id}:buyers`));
  const npcs = createBuyers(lot, now, lot.startPrice, rng, cfg);
  const session: LiveSession = {
    lot,
    bidStep: hall.bidStep,
    resetMs: hall.timerResetSeconds * 1000,
    costs: costParamsFor(hall, state.rank, balance),
    price: lot.startPrice,
    leader: null,
    bids: 0,
    startedAtMs: now,
    endsAtMs: now + lot.seconds * 1000,
    npcs,
    rng: rng.state,
  };
  return { state: { ...state, bidding: { ...state.bidding, session } }, events: [] };
}

function place(state: GameState): SystemResult {
  const ticked = tick(state); // сначала догоняем NPC до «сейчас»: ставка делается по свежей цене
  const cur = ticked.state;
  if (!cur.bidding.session || bidStatus(cur).blocked) return ticked;
  const rng = new Rng(cur.bidding.session.rng);
  const session = applyBid(cur.bidding.session, 'player', cur.clock.gameMs, rng);
  return {
    state: { ...cur, bidding: { ...cur.bidding, session: { ...session, rng: rng.state } } },
    events: ticked.events,
  };
}

/** Живые торги: (state, action) → { state, events }. Время берётся из state.clock.gameMs. */
export const biddingSystem: System<BiddingAction> = (state, action) => {
  switch (action?.type) {
    case 'bid.start':
      return start(state, action.lot, action.hall);
    case 'bid.place':
      return place(state);
    case 'bid.tick':
      return tick(state);
    default:
      return noop(state);
  }
};
