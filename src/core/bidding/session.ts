import { balance } from '../../data';
import type { GameEvent } from '../events';
import { Rng, seedToState } from '../rng';
import { nextBidAmount, purchaseCost } from './cost';
import { isNegotiable } from './negotiation';
import { contestingRivals, rescheduleBuyers } from './npc';
import type { LiveSession, LotResult, Purchase } from './types';

const cfg = balance.bidding;

/** Автоставка отвечает, если она есть, лимит достаёт до следующей суммы и лидирует не игрок. */
function autoAfterBid(s: LiveSession, bidderId: string, t: number): LiveSession['autoBid'] {
  if (!s.autoBid) return null;
  const can = bidderId !== 'player' && s.autoBid.limit >= nextBidAmount(s);
  return { ...s.autoBid, nextBidAt: can ? t + cfg.autoBidDelayMs : null };
}

/** Применяет ставку bidderId в момент t: цена, лидер, дедлайн, ответы NPC и автоставки. */
export function applyBid(s: LiveSession, bidderId: string, t: number, rng: Rng): LiveSession {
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
 * `budget` — сколько игрок может отдать за этот лот с учётом ставок в других торгах: дальше автоставка не идёт.
 */
export function runBidders(session: LiveSession, now: number, budget: number): LiveSession {
  let s = session;
  const rng = new Rng(s.rng);
  for (;;) {
    let who: string | null = null;
    let at = Infinity;
    for (const n of s.npcs) if (n.nextBidAt !== null && n.nextBidAt < at) ((who = n.id), (at = n.nextBidAt));
    if (s.autoBid?.nextBidAt != null && s.autoBid.nextBidAt < at) ((who = 'player'), (at = s.autoBid.nextBidAt));
    if (who === null || at > now || at >= s.endsAtMs) break;

    if (who === 'player') {
      const next = nextBidAmount(s);
      s = s.autoBid!.limit >= next && purchaseCost(next, s.costs) <= budget ? applyBid(s, 'player', at, rng) : { ...s, autoBid: { ...s.autoBid!, nextBidAt: null } };
    } else {
      const npc = s.npcs.find((n) => n.id === who)!;
      s = npc.limit >= nextBidAmount(s)
        ? applyBid(s, who, at, rng)
        : { ...s, npcs: s.npcs.map((n) => (n.id === who ? { ...n, nextBidAt: null } : n)) };
    }
  }
  return s === session ? session : { ...s, rng: rng.state };
}

/** Итог закрытых торгов: исход лота, покупка при победе, переговоры для непроданных, события. */
export function finishSession(seed: string, s: LiveSession): { result: LotResult; purchase: Purchase | null; events: GameEvent[] } {
  const { lot } = s;
  const reserveMet = lot.reserve === null || s.price >= lot.reserve;
  const status: LotResult['status'] =
    s.leader === null ? 'unsold' : !reserveMet ? 'reserve_not_met' : s.leader === 'player' ? 'won' : 'lost';
  const result: LotResult = { status, by: s.by, price: s.leader === null ? 0 : s.price, leader: s.leader, endedAtMs: s.endsAtMs };
  if (isNegotiable(status, s.leader, lot.reserve)) {
    result.negotiation = {
      lot,
      bidStep: s.bidStep,
      costs: s.costs,
      roundsLeft: balance.negotiation.rounds,
      counter: null,
      expiresAtMs: s.endsAtMs + balance.negotiation.validMinutes * 60_000,
      rng: seedToState(`${seed}:${lot.id}:negotiation`),
    };
  }
  const events: GameEvent[] = [{ type: 'lot.closed', lotId: lot.id, status, leader: result.leader, price: result.price }];
  let purchase: Purchase | null = null;
  if (status === 'won') {
    purchase = { lot, price: s.price, cost: purchaseCost(s.price, s.costs), wonAtMs: s.endsAtMs };
    events.push({ type: 'lot.won', lotId: lot.id, modelId: lot.modelId, price: s.price });
    for (const rivalId of contestingRivals(s.npcs, lot.startPrice)) events.push({ type: 'rival.beaten', rivalId, lotId: lot.id, price: s.price });
  }
  return { result, purchase, events };
}
