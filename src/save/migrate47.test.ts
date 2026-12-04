import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v46 → v47', () => {
  it('у сюжета появляется день последней открытки (ещё не было); сыгранные сцены и очередь сохраняются', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m47', 0)));
    const m = migrate({ ...s, version: 46, story: { seen: ['prologue', 'finale'], queue: ['rank_6'] } }) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.story).toEqual({ seen: ['prologue', 'finale'], queue: ['rank_6'], postcardDay: null });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
