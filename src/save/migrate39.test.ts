import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v38 → v39', () => {
  it('сейв без ремонтов проходит как есть и проходит схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m39', 0)));
    const m = migrate({ ...s, version: 38 }) as { version: number; garage: unknown };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.garage).toEqual(s.garage);
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
