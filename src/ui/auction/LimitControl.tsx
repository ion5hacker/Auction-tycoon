import { useState } from 'preact/hooks';
import { availableMoney, costParamsFor, maxAffordablePrice, sessionFor } from '../../core/bidding/cost';
import type { Lot } from '../../core/lots/types';
import { auctionById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { AmountStepper } from './AmountStepper';



/**
 * Pre-bid limit: the auction runs without the player up to this amount.
 * mode "enter" starts the session with the limit; mode "live" edits it in a running session.
 */
export function LimitControl({ lot, mode }: { lot: Lot; mode: 'enter' | 'live' }) {
  const hall = auctionById.get(lot.hallId)!;
  const game = useGame((s) => s.game);
  const startBid = useGame((s) => s.startBid);
  const setLimit = useGame((s) => s.setLimit);
  const current = sessionFor(game, lot.id)?.autoBid?.limit ?? null;
  const [value, setValue] = useState(() => Math.ceil((current ?? lot.startPrice * 1.3) / hall.bidStep) * hall.bidStep);

  const cap = maxAffordablePrice(availableMoney(game, lot.id), costParamsFor(hall, game));
  const effective = Math.min(value, cap);
  const affordable = cap >= lot.startPrice;

  return (
    <div class="panel limit" data-testid="limit">
      <h3 class="limit-title">{t('limit.title')}</h3>
      <p class="live-note">{t('limit.hint')}</p>
      {mode === 'live' && current !== null && <p class="live-leader" data-testid="limit-active">{t('limit.active', { amount: formatYen(current) })}</p>}
      <AmountStepper value={value} step={hall.bidStep} min={lot.startPrice} onChange={setValue} />
      {!affordable ? (
        <p class="live-note">{t('limit.noFunds')}</p>
      ) : (
        <>
          {effective < value && <p class="live-note" data-testid="limit-capped">{t('limit.capped', { amount: formatYen(effective) })}</p>}
          <button
            class="bid-btn small"
            data-testid="limit-set"
            onClick={() => (mode === 'enter' ? startBid(lot, hall, value) : setLimit(lot.id, value))}
          >
            {t(mode === 'enter' ? 'limit.set' : 'limit.change', { amount: formatYen(effective) })}
          </button>
        </>
      )}
      {mode === 'live' && current !== null && (
        <button class="btn" data-testid="limit-clear" onClick={() => setLimit(lot.id, null)}>
          {t('limit.clear')}
        </button>
      )}
    </div>
  );
}
