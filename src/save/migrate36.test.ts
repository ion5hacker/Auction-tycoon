import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v35 → v36', () => {
  it('у часов появляется нулевой долг перемотки; остальное как было; сейв проходит схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m36', 0)));
    s.clock = { gameMs: 123_000, lastRealMs: 456_000 };
    const m = migrate({ ...s, version: 35 }) as { version: number; clock: unknown };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.clock).toEqual({ gameMs: 123_000, lastRealMs: 456_000, rewindDebtMs: 0 });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
