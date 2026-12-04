import { MAX_LEVEL } from '../core/progression/xp';
import type { GameState } from '../core/state';
import { DEFAULT_STRATEGY, playDay, type Strategy } from './bot';
import { runSim, type PlayDay, type SimResult } from './run';
import { playSmartDay, SMART_STRATEGY } from './smart';

/**
 * Баланс по многим сидам: один сид — одна случайная партия, и разброс между сидами больше, чем эффект многих правок.
 * Пакет гоняет варианты бота на N сидах и печатает медиану [минимум–максимум] вех: дни рангов, капитал, сделки.
 */
export interface Variant {
  name: string;
  strategy: Strategy;
  play: PlayDay<Strategy>;
  start?: Partial<GameState>;
}

const smart = (name: string, over: Partial<typeof SMART_STRATEGY> = {}, start: Partial<GameState> = {}): Variant => ({
  name,
  strategy: { ...SMART_STRATEGY, ...over },
  play: playSmartDay as PlayDay<Strategy>,
  start,
});

/** Варианты пакета: новичок (одна страна, один зал), умный бот, его механики по одной, бедный старт и «руки прочь». */
export const BATCH_VARIANTS: Variant[] = [
  { name: 'novice (Russia, Tokyo)', strategy: DEFAULT_STRATEGY, play: playDay },
  smart('smart (all)'),
  smart('smart: no repair', { repair: false }),
  smart('smart: no collection', { collect: false }),
  smart('smart: no invest', { invest: false }),
  smart('smart: no containers', { containers: false }),
  smart('smart: no contracts', { contracts: false }),
  smart('poor ¥1M, no loans', { borrow: false }, { money: 1_000_000 }),
  smart('hands off from rank 3', { handsOff: true }),
];

/** Вехи одной партии. */
export interface Metrics {
  /** Первый день, когда ранг стал не ниже 2…6 (null — не дошёл). */
  rankDay: (number | null)[];
  maxLevelDay: number | null;
  /** Чистый капитал на 30, 60, 100-й день и в конце (null — партия короче этого дня). */
  worth: (number | null)[];
  deals: number;
  profitPerDeal: number;
  lossShare: number;
  bankruptDay: number | null;
}

export function metricsOf(r: SimResult): Metrics {
  const firstDay = (ok: (row: SimResult['rows'][number]) => boolean) => r.rows.find(ok)?.day ?? null;
  const at = (day: number) => (day <= r.rows.length ? r.rows[day - 1]!.netWorth : null);
  return {
    rankDay: [2, 3, 4, 5, 6].map((k) => firstDay((x) => x.rank >= k)),
    maxLevelDay: firstDay((x) => x.level >= MAX_LEVEL),
    worth: [30, 60, 100, r.rows.length].map(at),
    deals: r.deals,
    profitPerDeal: r.deals ? r.profit / r.deals : 0,
    lossShare: r.lossShare,
    bankruptDay: r.bankruptDay,
  };
}

export function runBatch(seeds: string[], days: number, variants: Variant[] = BATCH_VARIANTS): { variant: string; runs: Metrics[] }[] {
  return variants.map((v) => ({ variant: v.name, runs: seeds.map((seed) => metricsOf(runSim(seed, days, v.strategy, v.play, v.start ?? {}))) }));
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? NaN : s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};

const money = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1e3)}k`);

/** «медиана [мин–макс]»; для дней — сколько партий не дошли. */
function cell(xs: (number | null)[], fmt: (n: number) => string): string {
  const got = xs.filter((x): x is number => x !== null);
  if (got.length === 0) return '—';
  const miss = xs.length - got.length;
  return `${fmt(median(got))} [${fmt(Math.min(...got))}–${fmt(Math.max(...got))}]${miss ? ` ×${miss}` : ''}`;
}

export function formatBatch(title: string, batch: ReturnType<typeof runBatch>): string {
  const lines = [`== ${title} — median [min–max]; ×N: runs that never got there`];
  for (const { variant, runs } of batch) {
    const col = <T extends number | null>(f: (m: Metrics) => T) => runs.map(f);
    lines.push(`-- ${variant}`);
    lines.push(`   rank 2..6 day: ${[0, 1, 2, 3, 4].map((i) => cell(col((m) => m.rankDay[i]!), String)).join(' | ')}`);
    lines.push(`   max level day: ${cell(col((m) => m.maxLevelDay), String)}`);
    lines.push(`   worth d30/d60/d100/end: ${[0, 1, 2, 3].map((i) => cell(col((m) => m.worth[i] ?? null), money)).join(' | ')}`);
    lines.push(`   deals ${cell(col((m) => m.deals), String)}, per deal ${cell(col((m) => m.profitPerDeal), money)}, loss-making ${cell(col((m) => m.lossShare * 100), (n) => `${n.toFixed(0)}%`)}`);
    const broke = runs.filter((m) => m.bankruptDay !== null);
    if (broke.length) lines.push(`   BANKRUPT in ${broke.length}/${runs.length} runs (days ${broke.map((m) => m.bankruptDay).join(', ')})`);
  }
  return lines.join('\n');
}
