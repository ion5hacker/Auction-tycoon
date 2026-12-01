import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { act } from '../core/testing/bidKit';
import { generateLots } from '../core/lots/generate';
import { auctions } from '../data';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v27 → v28', () => {
  it('идущая сессия становится списком из одной (начал игрок), итоги помечаются игроком', () => {
    const lot = generateLots(auctions[0]!, 0, 'mig28')[0]!;
    const s = act(createInitialState('m28', 0), { type: 'bid.start', lot, hall: auctions[0]! }).state;
    const { by: _b, dropped: _d, ...old } = s.bidding.sessions[0]!;
    const v27 = JSON.parse(JSON.stringify({ ...s, version: 27, bidding: { session: old, results: { x: { status: 'lost', price: 5, leader: 'npc1', endedAtMs: 1 } } } }));
    const m = migrate(v27);
    expect(m.version).toBe(STATE_VERSION);
    expect(m.bidding).toEqual({ sessions: [{ ...old, by: 'player', dropped: false }], results: { x: { status: 'lost', by: 'player', price: 5, leader: 'npc1', endedAtMs: 1 } } });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });

  it('без торгов — пустой список', () => {
    const m = migrate({ ...createInitialState('m28', 0), version: 27, bidding: { session: null, results: {} } });
    expect(m.bidding).toEqual({ sessions: [], results: {} });
  });
});
