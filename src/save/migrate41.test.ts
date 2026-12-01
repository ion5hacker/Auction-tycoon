import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

const deal = (carId: string, modelId: string, countryId: string, profit: number) => ({
  carId, modelId, dealerId: 'dealer_vadim', countryId, soldAtMs: 0, salePrice: 1, currency: 'JPY', local: 1, rate: 1, fxEffect: 0, cost: 1, freight: 0, profit,
});

describe('миграция v40 → v41', () => {
  it('пустая коллекция; рекорды и списки — из журнала продаж; выполненных целей пока нет', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m41', 0)));
    // Журнал: новые сделки в начале.
    const journal = [deal('c', 'm1', 'russia', -300_000), deal('b', 'm2', 'mongolia', 900_000), deal('a', 'm1', 'russia', 100_000)];
    const { collection: _c, achievements: _a, ...old } = s;
    const m = migrate({ ...old, version: 40, sales: { ...s.sales, journal } }) as Record<string, unknown>;
    expect(m.version).toBe(STATE_VERSION);
    expect(m.collection).toEqual({ cars: [] });
    expect(m.achievements).toEqual({
      done: [],
      legacyDone: false,
      best: { carId: 'b', modelId: 'm2', countryId: 'mongolia', profit: 900_000 },
      worst: { carId: 'c', modelId: 'm1', countryId: 'russia', profit: -300_000 },
      models: ['m1', 'm2'],
      countries: ['russia', 'mongolia'],
    });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
  it('без сделок — пустая статистика', () => {
    const s = JSON.parse(JSON.stringify(createInitialState('m41e', 0)));
    const m = migrate({ ...s, version: 40 }) as Record<string, unknown>;
    expect(m.achievements).toEqual({ done: [], legacyDone: false, best: null, worst: null, models: [], countries: [] });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
});
