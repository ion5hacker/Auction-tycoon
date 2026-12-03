import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v42 → v43', () => {
  it('пустые счётчики работы штата; сотрудники без заданий проходят схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m43', 0)));
    const { crew: _c, ...old } = s;
    const emp = { id: 'bidder-1', roleId: 'bidder', level: 1, traits: [], hiredAtMs: 0, trainingUntilMs: null, fatigue: 0, restUntilMs: null };
    const m = migrate({ ...old, version: 42, staff: { ...s.staff, hired: [emp] } }) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.crew).toMatchObject({ day: -1, done: {} }); // v46 добавляет итоги дня и ленту
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
