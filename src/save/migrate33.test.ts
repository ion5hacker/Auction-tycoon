import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { mkLot } from '../core/testing/bidKit';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v32 → v33', () => {
  it('у машин на складе появляется seized: null; сейв проходит схему', () => {
    const car = { id: 'c', lot: mkLot({ id: 'c' }), price: 1, cost: 1, boughtAtMs: 0, damage: 0, status: 'arrived',
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false } };
    const v32 = { ...JSON.parse(JSON.stringify(createInitialState('m33', 0))), version: 32, garage: [car] };
    const m = migrate(v32) as { version: number; garage: { seized: unknown }[] };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.garage[0]!.seized).toBeNull();
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
