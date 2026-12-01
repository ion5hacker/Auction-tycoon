import { hallClosed } from '../worldEvents/info';
import { balance, carById, rivals } from '../../data';
import { meetsRequires } from '../requires';
import type { AuctionHall } from '../../schemas/auctions';
import { availableMoney, bidStatus, costParamsFor, maxAffordablePrice, nextBidAmount, sessionFor } from '../bidding/cost';
import { negotiate, type NegotiationAction } from '../bidding/negotiation';
import { pruneResults, resultsHorizonDay } from '../bidding/results';
import { applyBid, finishSession, runBidders } from '../bidding/session';
import { accreditationSuspended } from '../loans/info';
import { statMod } from '../effects';
import { createBuyers, createRivals } from '../bidding/npc';
import type { BidBy, LiveSession } from '../bidding/types';
import type { GameEvent } from '../events';
import type { Lot } from '../lots/types';
import { Rng, seedToState } from '../rng';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type BiddingAction =
  /**
   * Начать торги по лоту (можно, пока идут другие). `atMs` — начать в прошлом (поручение биддера, исполняемое
   * задним числом); по умолчанию «сейчас». `by` — кто начал (по умолчанию игрок).
   */
  | { type: 'bid.start'; lot: Lot; hall: AuctionHall; limit?: number; atMs?: number; by?: BidBy }
  | { type: 'bid.place'; lotId: string }
  | { type: 'bid.limit'; lotId: string; limit: number | null }
  /** Бросить лот: перестать торговать; лидирующая ставка игрока действует до итога. */
  | { type: 'bid.drop'; lotId: string }
  | { type: 'bid.tick' }
  /** Убирает устаревшие итоги лотов; роутер вызывает в начале `tickAll`, до догона поручений биддера. */
  | { type: 'bid.prune' }
  | NegotiationAction;

const cfg = balance.bidding;

/** Автоставка не может превышать то, что игрок способен оплатить со сборами (с учётом ставок в других лотах). */
const effectiveLimit = (state: GameState, s: Pick<LiveSession, 'costs'>, lotId: string, requested: number) =>
  Math.min(requested, maxAffordablePrice(availableMoney(state, lotId), s.costs));

const withSessions = (state: GameState, sessions: LiveSession[]): GameState => ({ ...state, bidding: { ...state.bidding, sessions } });
const replace = (state: GameState, s: LiveSession): GameState =>
  withSessions(state, state.bidding.sessions.map((x) => (x.lot.id === s.lot.id ? s : x)));

/**
 * Двигает все идущие торги до «сейчас»; закончившиеся закрываются по времени окончания (покупки и события —
 * в том же порядке при любой частоте тиков). Ничего не произошло — то же состояние.
 */
function tick(state: GameState): SystemResult {
  if (state.bidding.sessions.length === 0) return { state, events: [] };
  const now = state.clock.gameMs;
  let cur = state;
  for (const s of state.bidding.sessions) {
    const advanced = runBidders(sessionFor(cur, s.lot.id)!, now, availableMoney(cur, s.lot.id));
    if (advanced !== s) cur = replace(cur, advanced);
  }
  const done = cur.bidding.sessions.filter((s) => now >= s.endsAtMs).sort((a, b) => a.endsAtMs - b.endsAtMs);
  if (done.length === 0) return { state: cur, events: [] };
  const events: GameEvent[] = [];
  const purchases = [...cur.purchases];
  const results = { ...cur.bidding.results };
  for (const s of done) {
    const f = finishSession(cur.seed, s);
    results[s.lot.id] = f.result;
    if (f.purchase) purchases.push(f.purchase);
    events.push(...f.events);
  }
  const sessions = cur.bidding.sessions.filter((s) => now < s.endsAtMs);
  return { state: { ...cur, purchases, bidding: { sessions, results } }, events };
}

function start(state: GameState, lot: Lot, hall: AuctionHall, by: BidBy, limit?: number, atMs?: number): SystemResult {
  if (sessionFor(state, lot.id) || state.bidding.results[lot.id] || lot.hallId !== hall.id || hall.mode === 'tender' || !state.halls.joined.includes(hall.id) || hallClosed(state, hall.id) || accreditationSuspended(state)) return { state, events: [] };
  if (lot.day < resultsHorizonDay(state)) return { state, events: [] }; // итог такого лота мог быть уже убран: повторно не торгуем
  const now = atMs ?? state.clock.gameMs;
  const rng = new Rng(seedToState(`${state.seed}:${lot.id}:buyers`));
  const costs = costParamsFor(hall, state, balance);
  const npcs = createBuyers(lot, now, lot.startPrice, rng, cfg);
  if (meetsRequires(state, balance.rivals.requires)) {
    const carClass = carById.get(lot.modelId)?.class ?? '';
    npcs.push(...createRivals(lot, carClass, rivals, now, lot.startPrice, rng, cfg, { base: balance.rivals.baseChance, favoriteMult: balance.rivals.favoriteMult }));
  }
  const cap = limit === undefined ? 0 : effectiveLimit(state, { costs }, lot.id, limit);
  const session: LiveSession = {
    lot,
    by,
    dropped: false,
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
  return { state: withSessions(state, [...state.bidding.sessions, session]), events: [] };
}

/** Меняет или снимает лимит в идущих торгах лота. */
function setLimit(state: GameState, lotId: string, limit: number | null): SystemResult {
  const ticked = tick(state);
  const cur = ticked.state;
  const s = sessionFor(cur, lotId);
  if (!s || s.dropped) return ticked;
  const now = cur.clock.gameMs;
  let autoBid: LiveSession['autoBid'] = null;
  if (limit !== null) {
    const cap = effectiveLimit(cur, s, lotId, limit);
    autoBid = { limit: cap, nextBidAt: s.leader !== 'player' && cap >= nextBidAmount(s) ? now + cfg.autoBidDelayMs : null };
  }
  return { state: replace(cur, { ...s, autoBid }), events: ticked.events };
}

function place(state: GameState, lotId: string): SystemResult {
  const ticked = tick(state); // сначала догоняем остальных до «сейчас»: ставка делается по свежей цене
  const cur = ticked.state;
  const s = sessionFor(cur, lotId);
  if (!s || bidStatus(cur, lotId).blocked) return ticked;
  const rng = new Rng(s.rng);
  const next = applyBid(s, 'player', cur.clock.gameMs, rng);
  return { state: replace(cur, { ...next, rng: rng.state }), events: ticked.events };
}

/** Бросить лот: торги идут без игрока до конца; если он лидирует, его ставка в силе. */
function drop(state: GameState, lotId: string): SystemResult {
  const ticked = tick(state);
  const s = sessionFor(ticked.state, lotId);
  if (!s || s.dropped) return ticked;
  return { state: replace(ticked.state, { ...s, dropped: true, autoBid: null }), events: ticked.events };
}

/** Торги и переговоры: (state, action) → { state, events }. Время берётся из state.clock.gameMs. */
export const biddingSystem: System<BiddingAction> = (state, action) => {
  switch (action?.type) {
    case 'bid.start':
      return start(state, action.lot, action.hall, action.by ?? 'player', action.limit, action.atMs);
    case 'bid.place':
      return place(state, action.lotId);
    case 'bid.limit':
      return setLimit(state, action.lotId, action.limit);
    case 'bid.drop':
      return drop(state, action.lotId);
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
