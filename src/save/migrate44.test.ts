import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { mkLot } from '../core/testing/bidKit';
import { migrate } from './migrations';

describe('миграция v43 → v44', () => {
  it('машины на складе и прибывшие начинают простой «сейчас» (без счёта задним числом), машина в пути — без поля', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m44', 0)));
    const now = 5 * 24 * 3_600_000;
    const ship = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false };
    const base = { price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null };
    const garage = [
      { ...base, id: 'g', lot: mkLot({ id: 'g' }), status: 'in_garage', shipment: null },
      { ...base, id: 'a', lot: mkLot({ id: 'a' }), status: 'arrived', shipment: ship },
      { ...base, id: 's', lot: mkLot({ id: 's' }), status: 'shipping', shipment: ship },
    ];
    const m = migrate(JSON.parse(JSON.stringify({ ...s, version: 43, clock: { ...s.clock, gameMs: now }, garage }))) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    const out = m.garage as { id: string; idleSinceMs?: number }[];
    expect(out.map((c) => [c.id, c.idleSinceMs])).toEqual([['g', now], ['a', now], ['s', undefined]]);
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
