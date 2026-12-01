import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v30 → v31', () => {
  it('появляется пустой рынок; сейв проходит схему', () => {
    const { market: _m, ...rest } = JSON.parse(JSON.stringify(createInitialState('m31', 0)));
    const m = migrate({ ...rest, version: 30 });
    expect(m.version).toBe(STATE_VERSION);
    expect(m.market).toEqual({ stock: {} });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
