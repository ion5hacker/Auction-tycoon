import { balance } from '../../data';
import type { Deal } from './types';

/** Чем сделка достойна карточки «Поделиться»: рекорд прибыли в журнале, крупная прибыль или ничем (null). */
export type ShareReason = 'record' | 'big';

/**
 * Рекорд — прибыль строго больше, чем у любой другой сделки журнала (нужна хотя бы одна другая).
 * Крупная — прибыль не ниже `balance.share.minProfit`. Убыточные и мелкие сделки не предлагаются.
 */
export function shareReason(journal: readonly Deal[], deal: Deal): ShareReason | null {
  if (deal.profit <= 0) return null;
  const others = journal.filter((d) => d.carId !== deal.carId);
  if (others.length > 0 && others.every((d) => d.profit < deal.profit)) return 'record';
  return deal.profit >= balance.share.minProfit ? 'big' : null;
}
