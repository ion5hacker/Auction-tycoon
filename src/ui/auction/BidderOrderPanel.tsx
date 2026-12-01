import { useState } from 'preact/hooks';
import { placeBlock } from '../../core/systems/bidder';
import { hasStaff } from '../../core/staff/effects';
import type { Lot } from '../../core/lots/types';
import { auctionById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { AmountStepper } from './AmountStepper';
import { defaultLimit } from './defaultLimit';

/** Standing order for the hired bidder: the bidder trades this lot up to the limit, even while the player is away. */
export function BidderOrderPanel({ lot }: { lot: Lot }) {
  const game = useGame((s) => s.game);
  const place = useGame((s) => s.placeOrder);
  const cancel = useGame((s) => s.cancelOrder);
  const hall = auctionById.get(lot.hallId)!;
  const [value, setValue] = useState(() => defaultLimit(lot, hall));
  const order = game.bidder.orders.find((o) => o.lot.id === lot.id);

  if (order) {
    return (
      <div class="panel" data-testid="order-queued">
        <h3 class="limit-title">{t('bidder.title')}</h3>
        <p class="live-leader" data-leader="player">{t('bidder.queued', { amount: formatYen(order.limit) })}</p>
        <button class="btn" data-testid="order-cancel" onClick={() => cancel(lot.id)}>{t('bidder.cancel')}</button>
      </div>
    );
  }
  if (game.bidding.results[lot.id] || game.bidding.sessions.some((s) => s.lot.id === lot.id) || hall.mode === 'tender') return null;
  if (!hasStaff(game, 'bidder')) return <div class="panel" data-testid="order-hire"><p class="live-note">{t('bidder.hire')}</p></div>;

  const block = placeBlock(game, lot, value);
  return (
    <div class="panel limit" data-testid="order">
      <h3 class="limit-title">{t('bidder.title')}</h3>
      <p class="live-note">{t('bidder.hint')}</p>
      <AmountStepper value={value} step={hall.bidStep} min={lot.startPrice} onChange={setValue} />
      <button class="bid-btn small" data-testid="order-place" disabled={block !== null} onClick={() => place(lot, value)}>
        {t('bidder.place', { amount: formatYen(value) })}
      </button>
      {(block === 'full' || block === 'suspended') && <p class="live-note">{t(`bidder.blocked.${block}`)}</p>}
    </div>
  );
}
