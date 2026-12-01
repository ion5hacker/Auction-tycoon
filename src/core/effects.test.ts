import { afterEach, describe, it, expect } from 'vitest';
import type { Effect } from '../schemas/common';
import { collectEffects, effectSources, statMod, statMultiplier } from './effects';
import { createInitialState } from './state';

describe('effects', () => {
  const effects: Effect[] = [
    { stat: 'auctionFee', mod: -0.1 },
    { stat: 'auctionFee', mod: -0.05 },
    { stat: 'timerSeconds', mod: 1 },
  ];
  it('суммирует моды одного стата', () => {
    expect(1000 * statMultiplier(effects, 'auctionFee')).toBeCloseTo(850);
  });
  it('без эффектов значение не меняется', () => {
    expect(statMultiplier([], 'auctionFee')).toBe(1);
  });
});

describe('сборка эффектов по состоянию', () => {
  const builtin = [...effectSources];
  afterEach(() => void effectSources.splice(0, effectSources.length, ...builtin));

  it('одно состояние — одна сборка: повторный запрос не обходит источники заново', () => {
    let calls = 0;
    effectSources.push(() => (calls++, [{ stat: 'freight', mod: -0.2 }]));
    const s = createInitialState('fx-cache', 0);
    expect(statMod(s, 'freight')).toBeCloseTo(0.8);
    expect(statMod(s, 'portFee')).toBe(1);
    expect(collectEffects(s)).toBe(collectEffects(s));
    expect(calls).toBe(1);
  });

  it('новое состояние и сменившийся список источников собираются заново', () => {
    const s = createInitialState('fx-cache', 0);
    expect(statMod(s, 'freight')).toBe(1);
    effectSources.push(() => [{ stat: 'freight', mod: -0.5 }]);
    expect(statMod(s, 'freight')).toBeCloseTo(0.5);
    expect(statMod({ ...s, money: s.money + 1 }, 'freight')).toBeCloseTo(0.5);
  });
});
