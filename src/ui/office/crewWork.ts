import type { CrewState } from '../../schemas/staff';
import { t } from '../../i18n';

const ORDER = ['pay', 'ship', 'sell', 'repay', 'order'] as const;

/** "Team: bought 3, shipped 4, sold 2…" — only what the crew actually did; null when nothing. */
export function crewWorkLine(work: CrewState['work']): string | null {
  const parts = ORDER.filter((k) => work[k] > 0).map((k) => t(`crew.work.${k}`, { count: work[k] }));
  return parts.length ? t('crew.work.title', { list: parts.join(', ') }) : null;
}
