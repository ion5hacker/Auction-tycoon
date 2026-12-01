import { describe, it, expect } from 'vitest';
import { DEFAULT_STRATEGY, botLimit } from './bot';
import { formatReport } from './report';
import { runSim } from './run';
import { auctions } from '../data';
import { createInitialState } from '../core/state';
import { generateLots } from '../core/lots/generate';

const DAYS = 100;
const base = runSim('sim', DAYS);

// Прогоны бота на десятки дней под нагрузкой не укладываются в стандартные 5 с (T6).
describe('симуляция баланса', { timeout: 30_000 }, () => {
  it('детерминирована: тот же сид и стратегия — те же цифры', () => {
    expect(runSim('sim', 30)).toEqual(runSim('sim', 30));
    expect(runSim('other', 30)).not.toEqual(runSim('sim', 30));
  });

  it('деньги никогда не уходят в минус, а сделки сходятся с прибылью', () => {
    for (const r of base.rows) expect(r.money).toBeGreaterThanOrEqual(0);
    expect(base.rows).toHaveLength(DAYS);
    expect(base.rows.at(-1)!.profit).toBe(base.profit);
  });

  it('бот не застревает: после отправки есть выручка, и она не прекращается', () => {
    const half = base.rows[DAYS / 2 - 1]!;
    expect(half.deals).toBeGreaterThan(10);
    expect(base.deals).toBeGreaterThan(half.deals + 10);
  });

  it('границы баланса: за 100 дней капитал растёт в 3–30 раз, но не взрывается', () => {
    const start = 3_000_000;
    const end = base.rows.at(-1)!.netWorth;
    expect(end).toBeGreaterThan(start * 3);
    expect(end).toBeLessThan(start * 30);
  });

  it('навык важен: жадный бот чаще продаёт в убыток, чем осторожный', () => {
    const greedy = runSim('sim', DAYS, { ...DEFAULT_STRATEGY, margin: 0 });
    const careful = runSim('sim', DAYS, { ...DEFAULT_STRATEGY, margin: 0.2 });
    expect(greedy.lossShare).toBeGreaterThan(careful.lossShare);
    expect(greedy.lossShare).toBeGreaterThan(0.1); // переплата реально наказывается
    // Since step 11 some lots hide fraud (a dealer who finds it pays 15–35% less) and this bot cannot hire an inspector;
    // since wave 2 (task 8) country duties cut sale prices for a few days and this bot does not read the news (≈ 21% on seed "sim").
    expect(careful.lossShare).toBeLessThan(0.25);
  });

  it('предельная ставка бота всегда не ниже стартовой цены или равна нулю', () => {
    for (const lot of generateLots(auctions[0]!, 0, 'limit')) {
      const l = botLimit(createInitialState('limit', 0), lot, DEFAULT_STRATEGY);
      expect(l === 0 || l >= lot.startPrice).toBe(true);
    }
  });

  it('отчёт содержит заголовок, таблицу и итоговую строку', () => {
    const text = formatReport('t', base);
    expect(text).toContain('== t');
    expect(text).toContain('netWorth');
    expect(text).toMatch(/deals \d+ \(/);
  });
});
