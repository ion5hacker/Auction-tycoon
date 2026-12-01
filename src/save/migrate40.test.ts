import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v39 → v40', () => {
  it('старый счёт соперников: победы — это «увёл у тебя», кошелёк стартовый, память пустая', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m40', 0)));
    const old = { tanaka_trade: { wins: 3, spent: 4_200_000 }, mori_motors: { wins: 1, spent: 2_000_000 } };
    const m = migrate({ ...s, version: 39, rivals: old }) as { version: number; rivals: unknown };
    expect(m.version).toBe(STATE_VERSION);
    expect(m.rivals).toEqual({
      stats: {
        tanaka_trade: { wins: 3, spent: 4_200_000, taken: 3, beaten: 0, budget: 6_000_000 },
        mori_motors: { wins: 1, spent: 2_000_000, taken: 1, beaten: 0, budget: 10_000_000 },
      },
      day: -1,
      recent: [],
    });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
  it('пустой счёт проходит схему', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m40e', 0)));
    const m = migrate({ ...s, version: 39, rivals: {} });
    expect(m.rivals).toEqual({ stats: {}, day: -1, recent: [] });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
