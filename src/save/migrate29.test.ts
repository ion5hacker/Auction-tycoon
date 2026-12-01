import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { act, mkLot, QUIET } from '../core/testing/bidKit';
import { auctions } from '../data';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v28 → v29', () => {
  it('у торгов игрока бесплатная автоставка снимается, у биддера — остаётся', () => {
    const hall = auctions[0]!;
    let s = act(createInitialState('m29', 0), { type: 'bid.start', lot: mkLot({ ...QUIET, id: 'p' }), hall }).state;
    s = act(s, { type: 'bid.start', lot: mkLot({ ...QUIET, id: 'b' }), hall, limit: 400_000, by: 'bidder' }).state;
    const v28 = JSON.parse(JSON.stringify({ ...s, version: 28 }));
    v28.bidding.sessions[0].autoBid = { limit: 300_000, nextBidAt: 600 }; // как было до v29
    const m = migrate(v28);
    expect(m.version).toBe(STATE_VERSION);
    const sessions = (m.bidding as { sessions: { by: string; autoBid: unknown }[] }).sessions;
    expect(sessions.map((x) => [x.by, x.autoBid])).toEqual([['player', null], ['bidder', { limit: 400_000, nextBidAt: 600 }]]);
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
