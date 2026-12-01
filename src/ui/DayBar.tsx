import { useEffect, useState } from 'preact/hooks';
import { advanceClock, dayProgress, hoursToMs } from '../core/clock';
import { weekdayOfDay } from '../core/lots/generate';
import { balance } from '../data';
import { t } from '../i18n';
import { formatDuration } from '../i18n/format';
import { time, useGame } from '../store/gameStore';
import { DAY_MS, monthOfDay } from '../core/day';

const WARN_MS = balance.dayEndWarnMinutes * 60_000;

/**
 * Game day in the header: "Day N · weekday", time left until the day changes, and a thin progress bar;
 * the last minutes of the day are highlighted. Ticks on its own (from the last clock state), without touching the store.
 */
export function DayBar() {
  const clock = useGame((s) => s.game.clock);
  const [now, setNow] = useState(time.now);
  useEffect(() => {
    const id = setInterval(() => setNow(time.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const gameMs = advanceClock(clock, Math.max(now, clock.lastRealMs), hoursToMs(balance.maxOfflineHours), balance.clockJumpSeconds * 1000).clock.gameMs;
  const p = dayProgress(gameMs, DAY_MS);
  const ending = p.remainingMs <= WARN_MS;
  return (
    <div class={`day-bar${ending ? ' day-ending' : ''}`} data-testid="day-bar">
      <span data-testid="day-label">{t('day.label', { day: p.day + 1, weekday: t(`weekday.${weekdayOfDay(p.day)}`), month: t(`month.${monthOfDay(p.day)}`) })}</span>
      <span data-testid="day-left">{t(ending ? 'day.ending' : 'day.left', { time: formatDuration(p.remainingMs) })}</span>
      <div class="day-track" role="progressbar" aria-label={t('day.progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(p.share * 100)}>
        <div class="day-fill" style={{ width: `${(p.share * 100).toFixed(1)}%` }} />
      </div>
    </div>
  );
}
