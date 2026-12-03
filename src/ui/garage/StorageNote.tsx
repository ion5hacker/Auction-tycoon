import type { Car } from '../../core/logistics/types';
import { idleDays, storageBilling, storageDue, storageRate } from '../../core/storage/info';
import { balance } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/** How long a car has stood in the yard and what it costs: free days left, or the daily rate and the sum so far. */
export function StorageNote({ car }: { car: Car }) {
  const game = useGame((s) => s.game);
  const days = idleDays(game, car);
  const rate = storageRate(game, car);
  if (rate === 0) return <p class="live-note" data-testid={`storage-${car.id}`}>{t('storage.free', { days })}</p>;
  if (!storageBilling(game, car)) {
    return <p class="live-note" data-testid={`storage-${car.id}`}>{t('storage.grace', { days, left: balance.storage.freeDays - days, rate: formatYen(rate) })}</p>;
  }
  return (
    <p class="live-note" data-sign="neg" data-testid={`storage-${car.id}`}>
      {t('storage.paid', { days, rate: formatYen(rate), due: formatYen(storageDue(game, car)) })}
    </p>
  );
}
