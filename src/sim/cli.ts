import { DEFAULT_STRATEGY, type Strategy } from './bot';
import { formatReport } from './report';
import { runSim } from './run';

/** `npm run sim -- [days] [seed]`: прогон трёх стратегий (осторожная, базовая, жадная). */
export function main(args: string[]): void {
  const days = Number(args[0] ?? 100);
  const seed = args[1] ?? 'sim';
  const variants: [string, Strategy][] = [
    ['careful (margin 20%)', { ...DEFAULT_STRATEGY, margin: 0.2 }],
    ['default (margin 10%)', DEFAULT_STRATEGY],
    ['greedy (margin 0%)', { ...DEFAULT_STRATEGY, margin: 0 }],
  ];
  for (const [name, st] of variants) console.log(formatReport(`${name}, ${days} days, seed "${seed}"`, runSim(seed, days, st)) + '\n');
}
