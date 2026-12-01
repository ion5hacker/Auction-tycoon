import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { act, mkLot, QUIET, hall } from '../core/testing/bidKit';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

/** Strip v32 fields: what a v31 save looked like. */
function toV31(o: unknown): unknown {
  if (Array.isArray(o)) return o.map(toV31);
  if (!o || typeof o !== 'object') return o;
  const out = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toV31(v)])) as Record<string, unknown>;
  if (out.hidden && typeof out.hidden === 'object') delete (out.hidden as Record<string, unknown>).fraud;
  if ('arrivesAtMs' in out && 'carrierId' in out) delete out.insured;
  return out;
}

describe('миграция v31 → v32', () => {
  it('во всех снимках лотов — fraud: null, у рейсов — insured: false; сейв проходит схему', () => {
    let s = act(createInitialState('m32', 0), { type: 'bid.start', lot: mkLot({ ...QUIET, id: 'a' }), hall }).state;
    const car = { id: 'c', lot: mkLot({ id: 'c' }), price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'shipping' as const,
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: true } };
    s = { ...s, garage: [car] };
    const v31 = { ...(toV31(JSON.parse(JSON.stringify(s))) as object), version: 31 };
    expect(JSON.stringify(v31)).not.toContain('"fraud"');
    const m = migrate(v31) as unknown as typeof s;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.bidding.sessions[0]!.lot.hidden.fraud).toBeNull();
    expect(m.garage[0]!.lot.hidden.fraud).toBeNull();
    expect(m.garage[0]!.shipment!.insured).toBe(false);
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
