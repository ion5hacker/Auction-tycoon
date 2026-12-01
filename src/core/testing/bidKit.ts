import { auctions } from '../../data';
import { costParamsFor } from '../bidding/cost';
import { generateLots } from '../lots/generate';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { biddingSystem, type BiddingAction } from '../systems/bidding';

/** Shared helpers for bidding tests. Not imported by the app. */
export const hall = auctions[0]!;
export const baseLot = generateLots(hall, 0, 'bid-world')[0]!;

/** A lot with controlled prices: NPC limits are derived from marketPrice. */
export const mkLot = (o: Partial<Lot> = {}): Lot => ({ ...baseLot, ...o });
/** NPC limits are below the start price: nobody bids. */
export const QUIET = { marketPrice: 10_000, startPrice: 200_000, reserve: null } as const;
/** NPCs compete for the lot. */
export const BUSY = { marketPrice: 1_000_000, startPrice: 500_000, reserve: null } as const;

export const act = (s: GameState, a: BiddingAction) => biddingSystem(s, a);
export const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
export const tickTo = (s: GameState, ms: number) => act(at(s, ms), { type: 'bid.tick' });
/** The only (or first) running auction. */
export const session = (s: GameState) => s.bidding.sessions[0]!;

/** Auction started by the player; with `limit` — by the bidder on a standing order (only bidders auto-bid). */
export function started(lot: Lot, seed = 'w', money?: number, limit?: number): GameState {
  const s = createInitialState(seed, 0);
  return act(money === undefined ? s : { ...s, money }, { type: 'bid.start', lot, hall, limit, by: limit === undefined ? 'player' : 'bidder' }).state;
}

/** Plays the auctions to the end in steps of dt; player(now, state) -> true to bid in the first running one. */
export function play(s0: GameState, dt: number, player: (now: number, s: GameState) => boolean = () => false) {
  let s = s0;
  const events: ReturnType<typeof biddingSystem>['events'] = [];
  for (let now = 0; s.bidding.sessions.length > 0 && now < 1_000_000; now += dt) {
    s = at(s, now);
    if (player(now, s)) {
      const r = act(s, { type: 'bid.place', lotId: session(s).lot.id });
      s = r.state;
      events.push(...r.events);
    }
    const r = act(s, { type: 'bid.tick' });
    s = r.state;
    events.push(...r.events);
  }
  return { s, events };
}

/** Cost parameters of the test hall for a player of the given rank. */
export const costsAt = (rank = 1) => costParamsFor(hall, { ...createInitialState('costs', 0), rank });
