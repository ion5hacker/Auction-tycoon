import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v41 → v42', () => {
  it('компания жива: bankruptcy = null; сейв проходит схему', () => {
    const { bankruptcy: _b, ...old } = JSON.parse(JSON.stringify(createInitialState('m42', 0)));
    const m = migrate({ ...old, version: 41 }) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.bankruptcy).toBeNull();
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
