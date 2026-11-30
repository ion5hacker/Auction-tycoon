import { balance } from '../../data';
import type { GameEvent } from '../events';

/** Наивысший уровень: 1 + число порогов кривой. */
export const MAX_LEVEL = balance.xpCurve.length + 1;

/** Уровень по накопленному опыту: `xpCurve[i]` — сколько всего опыта нужно, чтобы стать уровнем i + 2. */
export function levelForXp(xp: number): number {
  let level = 1;
  for (const need of balance.xpCurve) if (xp >= need) level++;
  return level;
}

/** Сколько опыта до следующего уровня (null на максимальном) и суммарный порог текущего уровня. */
export function xpProgress(xp: number): { level: number; from: number; to: number | null } {
  const level = levelForXp(xp);
  return { level, from: level === 1 ? 0 : balance.xpCurve[level - 2]!, to: balance.xpCurve[level - 1] ?? null };
}

/** Опыт за событие (0 — событие не награждается). */
export function xpFor(e: GameEvent): number {
  const r = balance.xpRewards;
  if (e.type === 'lot.won') return r.lotWon;
  if (e.type === 'car.sold') return r.carSold + (e.profit > 0 ? r.profitableSale : 0);
  if (e.type === 'quest.done') return e.xp;
  return 0;
}
