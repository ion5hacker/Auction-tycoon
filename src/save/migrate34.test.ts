import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v33 → v34', () => {
  it('у сотрудников появляется trainingUntilMs: null; сейв проходит схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m34', 0)));
    s.staff.hired = [{ id: 'bidder-1', roleId: 'bidder', level: 1, traits: [], hiredAtMs: 0 }];
    const m = migrate({ ...s, version: 33 }) as { version: number; staff: { hired: { trainingUntilMs: unknown }[] } };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.staff.hired[0]!.trainingUntilMs).toBeNull();
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
