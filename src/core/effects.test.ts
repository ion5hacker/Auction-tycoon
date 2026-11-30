import { describe, it, expect } from 'vitest';
import type { Effect } from '../schemas/common';
import { applyStat } from './effects';

describe('effects', () => {
  const effects: Effect[] = [
    { stat: 'auctionFee', mod: -0.1 },
    { stat: 'auctionFee', mod: -0.05 },
    { stat: 'timerSeconds', mod: 1 },
  ];
  it('суммирует моды одного стата', () => {
    expect(applyStat(1000, effects, 'auctionFee')).toBeCloseTo(850);
  });
  it('без эффектов значение не меняется', () => {
    expect(applyStat(1000, [], 'auctionFee')).toBe(1000);
  });
});
