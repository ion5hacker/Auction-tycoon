import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v47 → v48', () => {
  it('появляются крупные контракты: пусто, первое предложение — как только откроются; репутация не трогается', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m48', 0)));
    const { contracts: _new, ...old } = s;
    const m = migrate({ ...old, version: 47, reputation: 0 }) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.contracts).toEqual({ list: [], nextId: 1, lastOfferDay: -1000 });
    expect(m.reputation).toBe(0);
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
