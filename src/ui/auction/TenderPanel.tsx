import { useState } from 'preact/hooks';
import { purchaseCost, costParamsFor } from '../../core/bidding/cost';
import type { Lot } from '../../core/lots/types';
import { tenderBlock } from '../../core/systems/tender';
import { auctionById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { AmountStepper } from './AmountStepper';
import { defaultLimit } from './defaultLimit';

/** A tender lot: one sealed bid, can be replaced or withdrawn until the end of the auction day. */
export function TenderPanel({ lot }: { lot: Lot }) {
  const hall = auctionById.get(lot.hallId)!;
  const game = useGame((s) => s.game);
  const place = useGame((s) => s.placeTender);
  const cancel = useGame((s) => s.cancelTender);
  const mine = game.tenders.bids.find((b) => b.lot.id === lot.id);
  const [value, setValue] = useState(() => mine?.amount ?? defaultLimit(lot, hall));
  const block = tenderBlock(game, lot, hall, value);
  const cost = purchaseCost(value, costParamsFor(hall, game));
  return (
    <div class="panel limit" data-testid="tender">
      <h3 class="limit-title">{t('tender.title')}</h3>
      <p class="live-note">{t('tender.hint')}</p>
      {mine && <p class="live-leader" data-leader="player" data-testid="tender-mine">{t('tender.mine', { amount: formatYen(mine.amount), cost: formatYen(mine.cost) })}</p>}
      <AmountStepper value={value} step={hall.bidStep} min={lot.startPrice} onChange={setValue} />
      <p class="live-note" data-testid="tender-cost">{t('bidding.cost', { amount: formatYen(cost) })}</p>
      <button class="bid-btn" data-testid="tender-place" disabled={block !== null} onClick={() => place(lot, hall, value)}>
        {t(mine ? 'tender.replace' : 'tender.place', { amount: formatYen(value) })}
      </button>
      {block && block !== 'low' && block !== 'step' && <p class="live-note" data-testid="tender-blocked">{t(`tender.blocked.${block}`)}</p>}
      {mine && <button class="btn" data-testid="tender-cancel" onClick={() => cancel(lot.id)}>{t('tender.cancel')}</button>}
    </div>
  );
}
