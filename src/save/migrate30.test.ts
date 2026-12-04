import { describe, expect, it } from 'vitest';
import { createInitialState, STATE_VERSION } from '../core/state';
import { gameStateSchema } from '../schemas/gameState';
import { migrate } from './migrations';

/** Сейв v29: без поля `story`. */
function v29(over: Record<string, unknown> = {}) {
  const { story: _story, ...rest } = JSON.parse(JSON.stringify(createInitialState('m30', 0)));
  return { ...rest, ...over, version: 29 };
}

describe('миграция v29 → v30', () => {
  it('начатая игра: пролог отмечен сыгранным, очередь пуста; сейв проходит схему', () => {
    const m = migrate(v29({ clock: { gameMs: 5_000_000, lastRealMs: 0 } }));
    expect(m.version).toBe(STATE_VERSION);
    expect(m.story).toEqual({ seen: ['prologue'], queue: [], postcardDay: null });
    expect(gameStateSchema.safeParse(m).success).toBe(true);
  });
  it('отказ от обучения: сцены обучения тоже сыграны', () => {
    const m = migrate(v29({ clock: { gameMs: 1, lastRealMs: 0 }, tutorial: { skipped: true } }));
    expect((m.story as { seen: string[] }).seen).toEqual(['prologue', 'tutorial_first_bid', 'tutorial_win_lot', 'tutorial_pay_lot', 'tutorial_ship_car', 'tutorial_wait_ship', 'tutorial_sell_car']);
  });
  it('игра на нулевой минуте (ещё не начата) получит пролог', () => {
    expect(migrate(v29()).story).toEqual({ seen: [], queue: [], postcardDay: null });
  });
});
