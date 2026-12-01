import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { generateLots } from '../core/lots/generate';
import { auctions } from '../data';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

describe('миграция v26 → v27', () => {
  it('у покупок снимается флаг paid, остальное не трогает', () => {
    const lot = generateLots(auctions[0]!, 0, 'mig27')[0]!;
    const v26 = { ...createInitialState('m27', 0), version: 26, money: 27, purchases: [{ lot, price: 5, cost: 7, paid: false, wonAtMs: 3 }] };
    const migrated = migrate(JSON.parse(JSON.stringify(v26)));
    expect(migrated).toMatchObject({ version: STATE_VERSION, money: 27 });
    expect(migrated.purchases).toEqual([{ lot, price: 5, cost: 7, wonAtMs: 3 }]);
    expect(gameStateSchema.safeParse(migrated).success).toBe(true);
  });

  it('пустой список покупок остаётся пустым', () => {
    const migrated = migrate({ ...createInitialState('m27', 0), version: 26 });
    expect(migrated.purchases).toEqual([]);
  });
});
