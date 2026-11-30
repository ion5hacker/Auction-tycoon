import { activeEvents } from '../core/worldEvents/info';
import { t } from '../i18n';
import { formatDuration } from '../i18n/format';
import { useGame } from '../store/gameStore';
import { useClockTick } from './useClockTick';

/** World events in effect right now: what happened and how long it lasts. Nothing when it is quiet. */
export function NewsPanel() {
  const game = useGame((s) => s.game);
  const list = activeEvents(game);
  useClockTick(list.length > 0);
  if (list.length === 0) return null;
  return (
    <div class="panel" data-testid="news">
      {list.map(({ event, endMs }) => (
        <div key={event.id} data-testid={`news-${event.id}`}>
          <span class="lot-title">{t(event.nameKey)}</span>
          <p class="live-note">{t(event.textKey)}</p>
          <p class="live-note">{t('news.left', { time: formatDuration(endMs - game.clock.gameMs) })}</p>
        </div>
      ))}
    </div>
  );
}
