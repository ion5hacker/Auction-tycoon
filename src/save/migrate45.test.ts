import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v44 → v45', () => {
  it('контейнеров в сборке нет', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m45', 0)));
    const { containers: _c, ...old } = s;
    const m = migrate({ ...old, version: 44 }) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.containers).toEqual({ open: [], nextId: 1 });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
