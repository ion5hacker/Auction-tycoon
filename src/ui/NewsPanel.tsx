import { activeEvents } from '../core/worldEvents/info';
import { dealerById, staffRoleById } from '../data';
import { t } from '../i18n';
import { formatDuration } from '../i18n/format';
import { useGame } from '../store/gameStore';
import { useClockTick } from './useClockTick';

/** Text params of an event aimed at someone: the dealer's name or the employee's role (ids look like `<role>-<n>`). */
function targetParams(target: string | undefined): Record<string, string> {
  if (!target) return {};
  const dealer = dealerById.get(target);
  const role = staffRoleById.get(target.replace(/-\d+$/, ''));
  return { dealer: dealer ? t(dealer.nameKey) : target, role: role ? t(role.nameKey) : target };
}

/** World events in effect right now: what happened and how long it lasts. Nothing when it is quiet. */
export function NewsPanel() {
  const game = useGame((s) => s.game);
  const list = activeEvents(game);
  useClockTick(list.length > 0);
  if (list.length === 0) return null;
  return (
    <div class="panel" data-testid="news">
      {list.map(({ event, endMs, target }) => (
        <div key={event.id} data-testid={`news-${event.id}`}>
          <span class="lot-title">{t(event.nameKey)}</span>
          <p class="live-note">{t(event.textKey, targetParams(target))}</p>
          <p class="live-note">{t('news.left', { time: formatDuration(endMs - game.clock.gameMs) })}</p>
        </div>
      ))}
    </div>
  );
}
