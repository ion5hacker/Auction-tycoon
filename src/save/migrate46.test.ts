import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v45 → v46', () => {
  it('у штата появляются итоги дня по видам дел (нули) и пустая лента; счётчики дел за день сохраняются', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m46', 0)));
    const m = migrate({ ...s, version: 45, crew: { day: 7, done: { 'buyer-1': 3 } } }) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.crew).toEqual({ day: 7, done: { 'buyer-1': 3 }, work: { order: 0, pay: 0, ship: 0, sell: 0, repay: 0 }, log: [] });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
