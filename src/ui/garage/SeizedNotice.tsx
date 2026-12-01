import type { Car } from '../../core/logistics/types';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { useClockTick } from '../useClockTick';

/** A car held by customs: how long it waits for free, or pay the fine and take it now. Selling is blocked meanwhile. */
export function SeizedNotice({ car }: { car: Car }) {
  const now = useGame((s) => s.game.clock.gameMs);
  const money = useGame((s) => s.game.money);
  const release = useGame((s) => s.releaseCar);
  useClockTick(car.seized !== null); // only held cars count down
  if (!car.seized) return null;
  const { untilMs, fine } = car.seized;
  return (
    <div class="seized" data-testid={`seized-${car.id}`}>
      <p class="live-note" data-sign="neg">{t('customs.held', { time: formatDuration(Math.max(0, untilMs - now)) })}</p>
      <button class="btn small" data-testid={`release-${car.id}`} disabled={money < fine} onClick={() => release(car.id)}>
        {t('customs.pay', { amount: formatYen(fine) })}
      </button>
    </div>
  );
}
