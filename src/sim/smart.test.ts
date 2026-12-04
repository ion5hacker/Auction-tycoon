import { describe, it, expect } from 'vitest';
import { runSim } from './run';
import { playSmartDay, SMART_STRATEGY, bestDestination, smartLimit } from './smart';
import { auctions } from '../data';
import { freightSaving } from './smartInvest';
import { createInitialState } from '../core/state';
import { generateLots } from '../core/lots/generate';

const DAYS = 100;
const run = (over = {}) => runSim('sim', DAYS, { ...SMART_STRATEGY, ...over }, playSmartDay);
const smart = run();

// Прогоны бота на 50–100 дней идут 4–5 с; под нагрузкой стандартных 5 с не хватает (T6).
describe('умный бот симуляции', { timeout: 30_000 }, () => {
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

  it('тендерный зал: заявки дают больше сделок в день', () => {
    const noTender = run({ tenders: false });
    expect(smart.deals).toBeGreaterThan(noTender.deals * 1.1);
  });

  it('инвестиции окупаются: склад на своём маршруте бот покупает, капитал с ними не меньше, деньги не уходят в минус', () => {
    expect(smart.owned).toContain('warehouse_toyama');
    const noInvest = run({ invest: false });
    expect(smart.rows.at(-1)!.netWorth).toBeGreaterThanOrEqual(noInvest.rows.at(-1)!.netWorth);
    for (const r of noInvest.rows) expect(r.money).toBeGreaterThanOrEqual(0);
  });

  it('своё судно на ранге 6 окупается за срок расчёта бота — бот его покупает', () => {
    // 200 дней: с событиями-рисками второй волны (пошлины, пропавший дилер) ранг 6 приходит ближе к 150-му дню.
    expect(runSim('sim', 200, SMART_STRATEGY, playSmartDay).owned).toContain('blue_marlin');
  });

  it('на ранге 6 бот берёт крупные контракты и выполняет их, растёт репутация', () => {
    const r = runSim('sim', 150, SMART_STRATEGY, playSmartDay);
    expect(r.contracts.done).toBeGreaterThan(0);
    expect(r.contracts.done).toBeGreaterThan(r.contracts.failed);
    expect(r.contracts.reputation).toBeGreaterThan(0);
  });

  it('экономия склада/судна считается как неотрицательная величина', () => {
    const s = createInitialState('inv', 0);
    expect(freightSaving(s, { ...s, warehouses: { owned: ['warehouse_toyama'], paidThroughDay: 0 } })).toBeGreaterThanOrEqual(0);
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
