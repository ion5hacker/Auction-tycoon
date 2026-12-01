import { hallClosed } from '../worldEvents/info';
import { balance, carById, rivals } from '../../data';
import { meetsRequires } from '../requires';
import type { AuctionHall } from '../../schemas/auctions';
import { availableMoney, bidStatus, costParamsFor, maxAffordablePrice, nextBidAmount, purchaseCost } from '../bidding/cost';
import { isNegotiable, negotiate, type NegotiationAction } from '../bidding/negotiation';
import { pruneResults, resultsHorizonDay } from '../bidding/results';
import { accreditationSuspended } from '../loans/info';
import { statMod } from '../effects';
import { createBuyers, createRivals, rescheduleBuyers } from '../bidding/npc';
import type { LiveSession, LotResult } from '../bidding/types';
import type { GameEvent } from '../events';
import type { Lot } from '../lots/types';
import { Rng, seedToState } from '../rng';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type BiddingAction =
  /** `atMs` — начать торги в прошлом (поручение биддера, исполняемое задним числом); по умолчанию «сейчас». */
  | { type: 'bid.start'; lot: Lot; hall: AuctionHall; limit?: number; atMs?: number }
  | { type: 'bid.place' }
  | { type: 'bid.limit'; limit: number | null }
  | { type: 'bid.tick' }
  /** Убирает устаревшие итоги лотов; роутер вызывает в начале `tickAll`, до догона поручений биддера. */
  | { type: 'bid.prune' }
  | NegotiationAction;

const cfg = balance.bidding;

/** Автоставка не может превышать то, что игрок способен оплатить со сборами. */
const effectiveLimit = (state: GameState, s: Pick<LiveSession, 'costs'>, requested: number) =>
  Math.min(requested, maxAffordablePrice(availableMoney(state), s.costs));

/** Автоставка отвечает, если она есть, лимит достаёт до следующей суммы и лидирует не игрок. */
function autoAfterBid(s: LiveSession, bidderId: string, t: number): LiveSession['autoBid'] {
  if (!s.autoBid) return null;
  const can = bidderId !== 'player' && s.autoBid.limit >= nextBidAmount(s);
  return { ...s.autoBid, nextBidAt: can ? t + cfg.autoBidDelayMs : null };
}

/** Применяет ставку bidderId в момент t: цена, лидер, дедлайн, ответы NPC и автоставки. */
function applyBid(s: LiveSession, bidderId: string, t: number, rng: Rng): LiveSession {
  const price = nextBidAmount(s);
  const next = { ...s, price, leader: bidderId, bids: s.bids + 1, endsAtMs: Math.max(s.endsAtMs, t + s.resetMs) };
  return {
    ...next,
    npcs: rescheduleBuyers(s.npcs, bidderId, t, nextBidAmount(next), rng, cfg),
    autoBid: autoAfterBid(next, bidderId, t),
  };
}

/**
 * Прогоняет ставки NPC и автоставку игрока до `now` в хронологическом порядке (при равенстве времени
 * NPC раньше игрока). Результат не зависит от частоты вызовов: случайность берётся из session.rng
 * строго по порядку событий, у автоставки задержка фиксирована.
 */
function runBidders(session: LiveSession, now: number): LiveSession {
  let s = session;
  const rng = new Rng(s.rng);
  for (;;) {
    let who: string | null = null;
    let at = Infinity;
    for (const n of s.npcs) if (n.nextBidAt !== null && n.nextBidAt < at) ((who = n.id), (at = n.nextBidAt));
    if (s.autoBid?.nextBidAt != null && s.autoBid.nextBidAt < at) ((who = 'player'), (at = s.autoBid.nextBidAt));
    if (who === null || at > now || at >= s.endsAtMs) break;

    if (who === 'player') {
      s = s.autoBid!.limit >= nextBidAmount(s) ? applyBid(s, 'player', at, rng) : { ...s, autoBid: { ...s.autoBid!, nextBidAt: null } };
    } else {
      const npc = s.npcs.find((n) => n.id === who)!;
      s = npc.limit >= nextBidAmount(s)
        ? applyBid(s, who, at, rng)
        : { ...s, npcs: s.npcs.map((n) => (n.id === who ? { ...n, nextBidAt: null } : n)) };
    }
  }
  return s === session ? session : { ...s, rng: rng.state };
}

/** Закрывает торги: исход лота, покупка при победе, переговоры для непроданных, события. */
function finish(state: GameState, s: LiveSession): SystemResult {
  const { lot } = s;
  const reserveMet = lot.reserve === null || s.price >= lot.reserve;
  const status: LotResult['status'] =
    s.leader === null ? 'unsold' : !reserveMet ? 'reserve_not_met' : s.leader === 'player' ? 'won' : 'lost';
  const result: LotResult = { status, price: s.leader === null ? 0 : s.price, leader: s.leader, endedAtMs: s.endsAtMs };
  if (isNegotiable(status, s.leader, lot.reserve)) {
    result.negotiation = {
      lot,
      bidStep: s.bidStep,
      costs: s.costs,
      roundsLeft: balance.negotiation.rounds,
      counter: null,
      expiresAtMs: s.endsAtMs + balance.negotiation.validMinutes * 60_000,
      rng: seedToState(`${state.seed}:${lot.id}:negotiation`),
    };
  }
  const events: GameEvent[] = [{ type: 'lot.closed', lotId: lot.id, status, leader: result.leader, price: result.price }];
  const purchases = [...state.purchases];
  if (status === 'won') {
    purchases.push({ lot, price: s.price, cost: purchaseCost(s.price, s.costs), wonAtMs: s.endsAtMs });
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
  const advanced = runBidders(session, now);
  if (now >= advanced.endsAtMs) return finish(state, advanced);
  if (advanced === session) return { state, events: [] };
  return { state: { ...state, bidding: { ...state.bidding, session: advanced } }, events: [] };
}

function start(state: GameState, lot: Lot, hall: AuctionHall, limit?: number, atMs?: number): SystemResult {
  if (state.bidding.session || state.bidding.results[lot.id] || lot.hallId !== hall.id || hall.mode === 'tender' || !state.halls.joined.includes(hall.id) || hallClosed(state, hall.id) || accreditationSuspended(state)) return { state, events: [] };
  if (lot.day < resultsHorizonDay(state)) return { state, events: [] }; // итог такого лота мог быть уже убран: повторно не торгуем
  const now = atMs ?? state.clock.gameMs;
  const rng = new Rng(seedToState(`${state.seed}:${lot.id}:buyers`));
  const costs = costParamsFor(hall, state, balance);
  const npcs = createBuyers(lot, now, lot.startPrice, rng, cfg);
  if (meetsRequires(state, balance.rivals.requires)) {
    const carClass = carById.get(lot.modelId)?.class ?? '';
    npcs.push(...createRivals(lot, carClass, rivals, now, lot.startPrice, rng, cfg, { base: balance.rivals.baseChance, favoriteMult: balance.rivals.favoriteMult }));
  }
  const cap = limit === undefined ? 0 : effectiveLimit(state, { costs }, limit);
  const session: LiveSession = {
    lot,
    bidStep: hall.bidStep,
    resetMs: Math.round(hall.timerResetSeconds * 1000 * statMod(state, 'timerSeconds')),
    costs,
    price: lot.startPrice,
    leader: null,
    bids: 0,
    startedAtMs: now,
    endsAtMs: now + lot.seconds * 1000,
    npcs,
    autoBid: limit === undefined ? null : { limit: cap, nextBidAt: cap >= lot.startPrice ? now + cfg.autoBidDelayMs : null },
    rng: rng.state,
  };
  return { state: { ...state, bidding: { ...state.bidding, session } }, events: [] };
}

/** Меняет или снимает лимит в идущих торгах. */
function setLimit(state: GameState, limit: number | null): SystemResult {
  const ticked = tick(state);
  const cur = ticked.state;
  const s = cur.bidding.session;
  if (!s) return ticked;
  const now = cur.clock.gameMs;
  let autoBid: LiveSession['autoBid'] = null;
  if (limit !== null) {
    const cap = effectiveLimit(cur, s, limit);
    autoBid = { limit: cap, nextBidAt: s.leader !== 'player' && cap >= nextBidAmount(s) ? now + cfg.autoBidDelayMs : null };
  }
  return { state: { ...cur, bidding: { ...cur.bidding, session: { ...s, autoBid } } }, events: ticked.events };
}

function place(state: GameState): SystemResult {
  const ticked = tick(state); // сначала догоняем остальных до «сейчас»: ставка делается по свежей цене
  const cur = ticked.state;
  if (!cur.bidding.session || bidStatus(cur).blocked) return ticked;
  const rng = new Rng(cur.bidding.session.rng);
  const session = applyBid(cur.bidding.session, 'player', cur.clock.gameMs, rng);
  return {
    state: { ...cur, bidding: { ...cur.bidding, session: { ...session, rng: rng.state } } },
    events: ticked.events,
  };
}

/** Торги и переговоры: (state, action) → { state, events }. Время берётся из state.clock.gameMs. */
export const biddingSystem: System<BiddingAction> = (state, action) => {
  switch (action?.type) {
    case 'bid.start':
      return start(state, action.lot, action.hall, action.limit, action.atMs);
    case 'bid.place':
      return place(state);
    case 'bid.limit':
      return setLimit(state, action.limit);
    case 'bid.tick':
      return tick(state);
    case 'bid.prune':
      return { state: pruneResults(state), events: [] };
    case 'neg.offer':
    case 'neg.accept':
      return negotiate(state, action);
    default:
      return noop(state);
  }
};
