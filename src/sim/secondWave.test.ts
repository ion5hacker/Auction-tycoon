import { describe, it, expect } from 'vitest';
import { balance } from '../data';
import { runSim } from './run';
import { playSmartDay, SMART_STRATEGY } from './smart';

const DAYS = 100;
const run = (over = {}, start = {}) => runSim('sim', DAYS, { ...SMART_STRATEGY, ...over }, playSmartDay, start);
const all = run();
const POOR = { money: 1_000_000 };

// Механики второй волны глазами умного бота (задача 10). Цифры — из `npm run sim -- 150 <сид> new`, см. docs/PROGRESS.md.
describe('баланс второй волны', { timeout: 60_000 }, () => {
  it('подготовка на складе окупается, когда бот учитывает день простоя: готовит часть машин, прибыль выше', () => {
    const noRepair = run({ repair: false });
    expect(all.repairs).toBeGreaterThan(20);
    expect(all.repairs).toBeLessThan(all.deals); // не каждую машину: подготовка — выбор, а не обязательный ход
    expect(all.profit).toBeGreaterThan(noRepair.profit);
  });

  it('коллекция: бот собирает модели (не больше потолка бонуса), прибыль с ней выше', () => {
    const noCollect = run({ collect: false });
    expect(all.collection).toBeGreaterThan(0);
    expect(all.collection).toBeLessThanOrEqual(balance.collection.maxModels);
    expect(all.profit).toBeGreaterThan(noCollect.profit);
  });

  it('соперники с кошельком: уводят у бота лоты и уступают ему; выигрывают и там, где бота нет', () => {
    expect(all.rivals.taken).toBeGreaterThan(0);
    expect(all.rivals.beaten).toBeGreaterThan(0);
    expect(all.rivals.wins).toBeGreaterThan(all.rivals.taken * 2);
    expect(all.rivals.taken).toBeLessThan(all.deals / 2); // соперники мешают, но не душат
  });

  it('бедный старт: с кредитами бот выбирается, без кредитов — почти не торгует', () => {
    const poor = run({}, POOR);
    const stuck = run({ borrow: false }, POOR);
    for (const r of poor.rows) expect(r.money).toBeGreaterThanOrEqual(0);
    expect(poor.profit).toBeGreaterThan(0);
    expect(poor.rows.at(-1)!.debt).toBeLessThan(5_000_000);
    expect(stuck.deals).toBeLessThan(poor.deals / 5);
  });

  it('штат, который работает сам: с ранга 3 бот не кликает — закупщик, логист и агент зарабатывают', () => {
    const r = runSim('alpha', DAYS, { ...SMART_STRATEGY, handsOff: true }, playSmartDay);
    const atRank3 = r.rows.find((x) => x.rank >= 3)!;
    expect(r.deals - atRank3.deals).toBeGreaterThan(100);
    expect(r.profit - atRank3.profit).toBeGreaterThan(30_000_000);
    expect(r.bankruptDay).toBeNull();
  });
});
