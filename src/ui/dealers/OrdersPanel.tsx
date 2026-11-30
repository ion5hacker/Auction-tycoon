import { matchesOrder, orderPayout } from '../../core/orders/match';
import { dealerById } from '../../data';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { CarRow } from '../garage/CarRow';
import { useClockTick } from '../useClockTick';

/** Open dealer orders: the description, a fixed price, a deadline, and the arrived cars that fit. */
export function OrdersPanel() {
  const game = useGame((s) => s.game);
  const fulfill = useGame((s) => s.fulfillOrder);
  const open = game.orders.open;
  useClockTick(open.length > 0);
  if (open.length === 0) return null;
  return (
    <>
      <h2 class="section-title">{t('orders.title')}</h2>
      {open.map((o) => {
        const dealer = dealerById.get(o.dealerId)!;
        const fits = game.garage.filter((c) => matchesOrder(c, o));
        return (
          <div key={o.id} class="panel" data-testid={`order-${o.id}`}>
            <span class="lot-title">{t('orders.want', { cls: t(`car.class.${o.carClass}`), grade: o.minGrade })}</span>
            <p class="live-note">{t(dealer.nameKey)}</p>
            <p class="live-leader" data-leader="player" data-testid={`order-price-${o.id}`}>{t('orders.price', { amount: formatYen(o.price) })}</p>
            <p class="live-note" data-testid={`order-left-${o.id}`}>{t('orders.left', { time: formatDuration(Math.max(0, o.deadlineMs - game.clock.gameMs)) })}</p>
            <p class="live-note">{t('orders.risk')}</p>
            {fits.length === 0 && <p class="live-note" data-testid={`order-nocar-${o.id}`}>{t('orders.noCar')}</p>}
            {fits.map((c) => (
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
