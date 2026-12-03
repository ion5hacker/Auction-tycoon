import { useState } from 'preact/hooks';
import { keepBlock } from '../../core/collection/keep';
import type { Car } from '../../core/logistics/types';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';

/** "Keep it": the arrived car goes to the garage collection instead of a dealer. Asks once more before it happens. */
export function KeepButton({ car }: { car: Car }) {
  const game = useGame((s) => s.game);
  const keepCar = useGame((s) => s.keepCar);
  const [asking, setAsking] = useState(false);
  if (keepBlock(game, car)) return null;
  if (!asking) {
    return (
      <button class="btn small" data-testid={`keep-${car.id}`} onClick={() => setAsking(true)}>
        {t('collection.keep')}
      </button>
    );
  }
  return (
    <div data-testid={`keep-ask-${car.id}`}>
      <p class="live-note">{t('collection.keepAsk')}</p>
      <button class="bid-btn small" data-testid={`keep-yes-${car.id}`} onClick={() => keepCar(car.id)}>
        {t('collection.keepYes')}
      </button>
      <button class="btn small" data-testid={`keep-no-${car.id}`} onClick={() => setAsking(false)}>
        {t('collection.keepNo')}
      </button>
    </div>
  );
}
