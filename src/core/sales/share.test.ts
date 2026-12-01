import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { shareReason } from './share';
import type { Deal } from './types';

const deal = (carId: string, profit: number): Deal => ({
  carId, modelId: 'tomowa_corolo', dealerId: 'dealer_vadim', countryId: 'russia', soldAtMs: 0, salePrice: 1_000_000,
  currency: 'RUB', local: 1, rate: 1, fxEffect: 0, cost: 500_000, freight: 0, profit,
});
const MIN = balance.share.minProfit;

describe('карточка сделки: когда предлагать', () => {
  it('рекорд — прибыль больше, чем у всех остальных сделок журнала', () => {
    const best = deal('c3', 50_000);
    expect(shareReason([best, deal('c2', 10_000), deal('c1', 40_000)], best)).toBe('record');
    expect(shareReason([deal('c2', 10_000), deal('c1', 60_000)], deal('c2', 10_000))).toBeNull();
  });
  it('первая сделка — не рекорд, но крупная прибыль предлагается', () => {
    expect(shareReason([deal('c1', 10_000)], deal('c1', 10_000))).toBeNull();
    expect(shareReason([deal('c1', MIN)], deal('c1', MIN))).toBe('big');
  });
  it('ничья с прошлым рекордом — не рекорд; убыток — никогда', () => {
    expect(shareReason([deal('c2', 50_000), deal('c1', 50_000)], deal('c2', 50_000))).toBeNull();
    expect(shareReason([deal('c2', -5), deal('c1', -10)], deal('c2', -5))).toBeNull();
  });
});
