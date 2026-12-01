import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v37 → v38', () => {
  it('действующие события без цели остаются как есть; сейв проходит схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m38', 0)));
    s.events = { active: [{ id: 'storm', startMs: 0, endMs: 100 }], generatedThroughDay: 0 };
    const m = migrate({ ...s, version: 37 }) as { version: number; events: unknown };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.events).toEqual(s.events);
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
