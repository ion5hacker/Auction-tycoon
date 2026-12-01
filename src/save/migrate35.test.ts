import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v34 → v35', () => {
  it('у сотрудников fatigue 0 и restUntilMs null, у штата пустая нагрузка дня; сейв проходит схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m35', 0)));
    s.staff = { hired: [{ id: 'bidder-1', roleId: 'bidder', level: 2, traits: [], hiredAtMs: 0, trainingUntilMs: null, fatigue: 0, restUntilMs: null }], hiredTotal: 1, paidThroughDay: 3, load: { day: -1, lots: 0, overdue: 0 } };
    const m = migrate({ ...s, version: 34 }) as { version: number; staff: { hired: Record<string, unknown>[]; load: unknown; paidThroughDay: number } };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.staff.hired[0]).toMatchObject({ level: 2, fatigue: 0, restUntilMs: null });
    expect(m.staff.load).toEqual({ day: -1, lots: 0, overdue: 0 });
    expect(m.staff.paidThroughDay).toBe(3);
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
