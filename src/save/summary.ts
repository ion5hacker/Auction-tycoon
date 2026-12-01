import { dayOf } from '../core/clock';
import { balance } from '../data';
import { parseSave } from './codec';
import type { SaveRecord } from './types';

/** Краткая сводка сейва для выбора («у тебя ¥…, уровень…, день…»): облачный конфликт, резервные копии. */
export interface SaveSummary {
  money: number;
  level: number;
  rank: number;
  day: number;
  deals: number;
  updatedAt: number;
}

/** null — сейв не читается (повреждён или новее игры). */
export function summarize(rec: Pick<SaveRecord, 'data' | 'updatedAt'>): SaveSummary | null {
  try {
    const s = parseSave(rec.data);
    return { money: s.money, level: s.level, rank: s.rank, day: dayOf(s.clock.gameMs, balance.dayLengthMinutes * 60_000), deals: s.sales.stats.deals, updatedAt: rec.updatedAt };
  } catch {
    return null;
  }
}
