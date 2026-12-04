import { DEFAULT_STRATEGY, type Strategy } from './bot';
import { formatBatch, runBatch } from './batch';
import { formatReport } from './report';
import { runSim } from './run';
import { playSmartDay, SMART_STRATEGY } from './smart';

/** `npm run sim -- [days] [seed] [new|smart|seeds [N]]`: без режима — три стратегии (осторожная, базовая, жадная). */
export function main(args: string[]): void {
  const days = Number(args[0] ?? 100);
  const seed = args[1] ?? 'sim';
  if (args[2] === 'seeds') {
    // Пакет: сиды `<seed>1…<seed>N` (N — четвёртый аргумент, по умолчанию 8), медиана и разброс вех.
    const seeds = Array.from({ length: Number(args[3] ?? 8) }, (_, i) => `${seed}${i + 1}`);
    console.log(formatBatch(`${days} days, seeds ${seeds.join(' ')}`, runBatch(seeds, days)));
    return;
  }
  const variants: [string, Strategy][] = [
    ['careful (margin 20%)', { ...DEFAULT_STRATEGY, margin: 0.2 }],
    ['default (margin 10%)', DEFAULT_STRATEGY],
    ['greedy (margin 0%)', { ...DEFAULT_STRATEGY, margin: 0 }],
  ];
  if (args[2] === 'new') {
    // Механики второй волны: ремонт, коллекция, бедный старт с кредитами и без, инвестиции.
    const poor = { money: 1_000_000 };
    const v: [string, typeof SMART_STRATEGY, Partial<import('../core/state').GameState>][] = [
      ['smart (all)', SMART_STRATEGY, {}],
      ['smart: no repair', { ...SMART_STRATEGY, repair: false }, {}],
      ['smart: no collection', { ...SMART_STRATEGY, collect: false }, {}],
      ['smart: no invest', { ...SMART_STRATEGY, invest: false }, {}],
      ['smart: no containers', { ...SMART_STRATEGY, containers: false }, {}],
      ['poor ¥1M + loans', SMART_STRATEGY, poor],
      ['poor ¥1M, no loans', { ...SMART_STRATEGY, borrow: false }, poor],
      ['hands off from rank 3 (crew)', { ...SMART_STRATEGY, handsOff: true }, {}],
    ];
    for (const [name, st, start] of v) console.log(formatReport(`${name}, ${days} days, seed "${seed}"`, runSim(seed, days, st, playSmartDay, start)) + '\n');
    return;
  }
  if (args[2] === 'smart') {
    const v: [string, typeof SMART_STRATEGY][] = [
      ['smart (all)', SMART_STRATEGY],
      ['smart: no tenders', { ...SMART_STRATEGY, tenders: false }],
      ['smart: no invest', { ...SMART_STRATEGY, invest: false }],
      ['smart: no office', { ...SMART_STRATEGY, office: false }],
      ['smart: no loans', { ...SMART_STRATEGY, borrow: false }],
      ['smart: no inspector', { ...SMART_STRATEGY, inspector: false }],
      ['smart: no new halls', { ...SMART_STRATEGY, halls: false }],
      ['smart: Russia only', { ...SMART_STRATEGY, expand: false }],
    ];
    for (const [name, st] of v) console.log(formatReport(`${name}, ${days} days, seed "${seed}"`, runSim(seed, days, st, playSmartDay)) + '\n');
    return;
  }
  for (const [name, st] of variants) console.log(formatReport(`${name}, ${days} days, seed "${seed}"`, runSim(seed, days, st)) + '\n');
}
