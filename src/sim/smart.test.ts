import { describe, it, expect } from 'vitest';
import { runSim } from './run';
import { playSmartDay, SMART_STRATEGY, bestDestination, smartLimit } from './smart';
import { auctions } from '../data';
import { createInitialState } from '../core/state';
import { generateLots } from '../core/lots/generate';

const DAYS = 100;
const run = (over = {}) => runSim('sim', DAYS, { ...SMART_STRATEGY, ...over }, playSmartDay);
const smart = run();

describe('умный бот симуляции', () => {
  it('детерминирован', () => {
    expect(runSim('sim', 25, SMART_STRATEGY, playSmartDay)).toEqual(runSim('sim', 25, SMART_STRATEGY, playSmartDay));
  });

  it('деньги не уходят в минус, долги не копятся', () => {
    for (const r of smart.rows) expect(r.money).toBeGreaterThanOrEqual(0);
    expect(smart.rows.at(-1)!.debt).toBeLessThan(5_000_000);
  });

  it('нанимает юриста, открывает 3+ страны и доходит до ранга 4 за 50 дней, до ранга 5 за 100', () => {
    expect(smart.rows[49]!.rank).toBeGreaterThanOrEqual(4);
    expect(smart.rows[49]!.countries).toBeGreaterThanOrEqual(3);
    expect(smart.rows.at(-1)!.rank).toBeGreaterThanOrEqual(5);
  });

  it('второй зал и офис ускоряют рост капитала', () => {
    const noHalls = run({ halls: false });
    expect(smart.rows.at(-1)!.netWorth).toBeGreaterThan(noHalls.rows.at(-1)!.netWorth);
  });

  it('без расширения бот остаётся в одной стране и на ранге 3', () => {
    const russia = run({ expand: false });
    expect(russia.rows.at(-1)!.countries).toBe(1);
    expect(russia.rows.at(-1)!.rank).toBeLessThanOrEqual(3);
  });

  it('предел ставки — 0 или не ниже стартовой цены; страна выбирается из открытых', () => {
    const s = createInitialState('limit', 0);
    for (const lot of generateLots(auctions[0]!, 0, 'limit')) {
      const l = smartLimit(s, auctions[0]!, lot, SMART_STRATEGY);
      expect(l === 0 || l >= lot.startPrice).toBe(true);
      const d = bestDestination(s, lot, SMART_STRATEGY);
      if (d) expect(d.country.id).toBe('russia'); // ранг 1: открыта только Россия
    }
  });
});
