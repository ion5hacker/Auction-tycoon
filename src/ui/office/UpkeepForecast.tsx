import { runwayDays, runwayLow, upkeepPerDay } from '../../core/finance/upkeep';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/** Daily expenses and how many days the money lasts — the same numbers the day-start charges use (core/finance/upkeep.ts). */
export function UpkeepForecast({ detail = false }: { detail?: boolean }) {
  const game = useGame((s) => s.game);
  const u = upkeepPerDay(game);
  const days = runwayDays(game);
  if (days === null) return <p class="live-note" data-testid="upkeep-none">{t('upkeep.none')}</p>;
  return (
    <div data-testid="upkeep">
      {detail && <h3 class="limit-title">{t('upkeep.title')}</h3>}
      {detail && (
        <p class="live-note" data-testid="upkeep-row">
          {t('upkeep.row', { salaries: formatYen(u.salaries), rent: formatYen(u.rent), property: formatYen(u.property), interest: formatYen(u.interest), storage: formatYen(u.storage) })}
        </p>
      )}
      <p class="live-note" data-testid="upkeep-total">{t('upkeep.total', { total: formatYen(u.total) })}</p>
      <p class="live-note" data-signal={runwayLow(days) ? 'warning' : undefined} data-testid="upkeep-runway">{t('upkeep.runway', { count: days })}</p>
    </div>
  );
}

/** Warning under a hire or move button: after it the money lasts fewer days than `balance.finance.runwayWarnDays`. */
export function RunwayWarning({ days, testId }: { days: number | null; testId: string }) {
  if (!runwayLow(days)) return null;
  return <span class="lot-sub" data-signal="warning" data-testid={testId}>{t('upkeep.after', { count: Math.max(0, days ?? 0) })}</span>;
}
