import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v36 → v37', () => {
  it('обучение получает счётчик пройденных шагов 0; пропуск сохраняется; сейв проходит схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m37', 0)));
    s.tutorial = { skipped: true };
    const m = migrate({ ...s, version: 36 }) as { version: number; tutorial: unknown };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.tutorial).toEqual({ skipped: true, reached: 0 });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
