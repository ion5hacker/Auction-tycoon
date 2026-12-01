import { useState } from 'preact/hooks';
import { placeBlock } from '../../core/systems/bidder';
import type { Lot } from '../../core/lots/types';
import { balance, carById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useAuctionUi } from '../../store/auctionUi';
import { useGame } from '../../store/gameStore';
import type { GameState } from '../../core/state';
import type { AuctionHall } from '../../schemas/auctions';

/** Default limit for a fresh order: start price × 1.3, rounded up to the bid step. */
export const defaultLimit = (lot: Lot, hall: AuctionHall): number => Math.ceil((lot.startPrice * 1.3) / hall.bidStep) * hall.bidStep;

/** Can this lot be picked for a batch order at all (the queue size is checked separately)? */
export function pickable(game: GameState, lot: Lot, hall: AuctionHall): boolean {
  const block = placeBlock(game, lot, defaultLimit(lot, hall));
  return block === null || block === 'full';
}

/** Free places in the bidder's queue. */
export const queueRoom = (game: GameState): number => balance.bidder.maxOrders - game.bidder.orders.length;

/** Picked lots with a limit each, and one button to give them all to the bidder. */
export function BatchOrder({ lots, hall }: { lots: readonly Lot[]; hall: AuctionHall }) {
  const { batch, toggleBatch } = useAuctionUi();
  const placeOrders = useGame((s) => s.placeOrders);
  const [limits, setLimits] = useState<Record<string, number>>({});
  if (!batch) return null;
  const picked = lots.filter((l) => batch.includes(l.id));
  const limitOf = (l: Lot) => limits[l.id] ?? defaultLimit(l, hall);
  const bump = (l: Lot, d: number) => setLimits({ ...limits, [l.id]: Math.max(l.startPrice, limitOf(l) + d * hall.bidStep) });
  const submit = () => {
    placeOrders(picked.map((lot) => ({ lot, limit: limitOf(lot) })));
    toggleBatch();
  };
  return (
    <div class="panel batch" data-testid="batch">
      <h3 class="limit-title">{t('batch.title')}</h3>
      <p class="live-note">{picked.length === 0 ? t('batch.hint', { count: queueRoom(useGame.getState().game) }) : t('batch.note')}</p>
      {picked.map((l) => (
        <div class="batch-row" key={l.id} data-testid={`batch-${l.id}`}>
          <span class="batch-lot">{t('auction.lot.number', { n: l.number })} · {t(carById.get(l.modelId)!.nameKey)}</span>
          <div class="batch-stepper">
            <button class="btn small" aria-label={t('batch.less')} onClick={() => bump(l, -1)}>−</button>
            <b class="batch-limit">{formatYen(limitOf(l))}</b>
            <button class="btn small" aria-label={t('batch.more')} onClick={() => bump(l, 1)}>+</button>
          </div>
        </div>
      ))}
      <div class="active-actions">
        <button class="bid-btn small" data-testid="batch-place" disabled={picked.length === 0} onClick={submit}>
          {t('batch.place', { count: picked.length })}
        </button>
        <button class="btn small" data-testid="batch-cancel" onClick={toggleBatch}>{t('batch.cancel')}</button>
      </div>
    </div>
  );
}
