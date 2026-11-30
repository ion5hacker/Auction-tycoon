import { matchesOrder, orderPayout } from '../../core/orders/match';
import { advanceShare } from '../../core/orders/match';
import { trustOf } from '../../core/dealers/trust';
import { auctionById, carById, dealerById } from '../../data';
import { t } from '../../i18n';
import { formatDuration, formatPercent, formatYen } from '../../i18n/format';
import { useAuctionUi } from '../../store/auctionUi';
import { useGame } from '../../store/gameStore';
import { CarRow } from '../garage/CarRow';
import { useClockTick } from '../useClockTick';

/** Open dealer orders: the description, a fixed price, a deadline, and the arrived cars that fit. */
export function OrdersPanel() {
  const game = useGame((s) => s.game);
  const fulfill = useGame((s) => s.fulfillOrder);
  const accept = useGame((s) => s.acceptOrder);
  const setTab = useGame((s) => s.setTab);
  const select = useAuctionUi((s) => s.select);
  const selectHall = useAuctionUi((s) => s.selectHall);
  const open = game.orders.open;
  useClockTick(open.length > 0);
  if (open.length === 0) return <div class="panel" data-testid="orders-empty">{t('orders.empty')}</div>;
  return (
    <>
      {open.map((o) => {
        const dealer = dealerById.get(o.dealerId)!;
        const fits = game.garage.filter((c) => matchesOrder(c, o));
        return (
          <div key={o.id} class="panel" data-testid={`order-${o.id}`}>
            {o.kind === 'lot' && o.lot ? (
              <>
                <span class="lot-title">{t('orders.lot', { n: o.lot.number, hall: t(auctionById.get(o.lot.hallId)!.nameKey), model: t(carById.get(o.lot.modelId)!.nameKey) })}</span>
                <p class="live-note">{t(dealer.nameKey)}</p>
                <p class="live-leader" data-leader="player" data-testid={`order-budget-${o.id}`}>{t('orders.budget', { amount: formatYen(o.budget), pct: formatPercent(o.commission) })}</p>
                {game.clock.gameMs < o.buyByMs && (
                  <button class="btn small" data-testid={`order-openlot-${o.id}`} onClick={() => { selectHall(o.lot!.hallId); select(o.lot!.id); setTab('auction'); }}>{t('orders.openLot')}</button>
                )}
                {!o.accepted && (
                  <>
                    <p class="live-note" data-testid={`order-prepay-${o.id}`}>
                      {advanceShare(trustOf(game, o.dealerId)) > 0
                        ? t('orders.prepay', { amount: formatYen(Math.round(o.budget * (1 + o.commission) * advanceShare(trustOf(game, o.dealerId)))) })
                        : t('orders.noPrepay')}
                    </p>
                    {game.clock.gameMs < o.buyByMs && (
                      <button class="bid-btn small" data-testid={`order-accept-${o.id}`} onClick={() => accept(o.id)}>{t('orders.accept')}</button>
                    )}
                  </>
                )}
                {o.accepted && o.advance > 0 && <p class="live-note" data-testid={`order-advance-${o.id}`}>{t('orders.advance', { amount: formatYen(o.advance) })}</p>}
              </>
            ) : (
              <>
                <span class="lot-title">{t('orders.want', { cls: t(`car.class.${o.carClass}`), grade: o.minGrade })}</span>
                <p class="live-note">{t(dealer.nameKey)}</p>
                <p class="live-leader" data-leader="player" data-testid={`order-price-${o.id}`}>{t('orders.price', { amount: formatYen(o.price) })}</p>
              </>
            )}
            <p class="live-note" data-testid={`order-left-${o.id}`}>{t('orders.left', { time: formatDuration(Math.max(0, (o.accepted ? o.deadlineMs : o.buyByMs) - game.clock.gameMs)) })}</p>
            <p class="live-note">{t(o.kind === 'lot' ? 'orders.riskLot' : 'orders.risk')}</p>
            {o.accepted && fits.length === 0 && <p class="live-note" data-testid={`order-nocar-${o.id}`}>{t('orders.noCar')}</p>}
            {o.accepted && fits.map((c) => (
              <CarRow key={c.id} lot={c.lot} testId={`order-car-${o.id}-${c.id}`}>
                <button class="bid-btn small" data-testid={`order-fulfill-${o.id}-${c.id}`} onClick={() => fulfill(o.id, c.id)}>
                  {t('orders.fulfill', { amount: formatYen(orderPayout(c, o)) })}
                </button>
              </CarRow>
            ))}
          </div>
        );
      })}
    </>
  );
}
