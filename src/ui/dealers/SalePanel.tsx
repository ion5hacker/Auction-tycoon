import { useState } from 'preact/hooks';
import { askBlock } from '../../core/systems/dealers';
import { SALE_STEP } from '../../core/sales/pricing';
import type { Car } from '../../core/logistics/types';
import { dealerById } from '../../data';
import { t } from '../../i18n';
import { formatPercent, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { AmountStepper } from '../auction/AmountStepper';
import { useClockTick } from '../useClockTick';

/** Haggling with a dealer over one car. The dealer's ceiling is never shown. */
export function SalePanel({ car }: { car: Car }) {
  const game = useGame((s) => s.game);
  const ask = useGame((s) => s.askPrice);
  const accept = useGame((s) => s.acceptOffer);
  const [value, setValue] = useState<number | null>(null);
  const o = game.sales.offers[car.id];
  useClockTick(!!o);
  if (!o) return null;

  const amount = Math.max(value ?? o.offer + SALE_STEP * 10, o.offer + SALE_STEP);
  const block = askBlock(game, car.id, amount);
  const profit = (price: number) => price - car.cost - (car.shipment?.fee ?? 0);
  return (
    <div class="sale" data-testid={`sale-${car.id}`}>
      <p class="live-leader" data-leader="player" data-testid={`sale-offer-${car.id}`}>
        {t('sale.offer', { amount: formatYen(o.offer) })}
      </p>
      {car.damage > 0 && <p class="live-note" data-sign="neg" data-testid={`sale-damaged-${car.id}`}>{t('sale.damaged', { pct: formatPercent(car.damage) })}</p>}
      {o.found && <p class="live-note" data-testid={`sale-found-${car.id}`}>{t('sale.found')}</p>}
      <p class="live-note">{t('sale.profit', { amount: formatYen(profit(o.offer)) })}</p>
      <button class="bid-btn small" data-testid={`sale-accept-${car.id}`} onClick={() => accept(car.id)}>
        {t('sale.accept', { amount: formatYen(o.offer) })}
      </button>
      <p data-testid={`sale-rounds-${car.id}`}>{t('sale.rounds', { count: o.roundsLeft })}</p>
      <AmountStepper value={amount} step={SALE_STEP} min={o.offer + SALE_STEP} onChange={setValue} />
      <button class="bid-btn small" data-testid={`sale-ask-${car.id}`} disabled={block !== null} onClick={() => ask(car.id, amount)}>
        {t('sale.ask', { amount: formatYen(amount) })}
      </button>
      <p class="live-note">{block === 'rounds' || block === 'low' ? t(`sale.blocked.${block}`) : t('sale.hint')}</p>
      <p class="live-note" data-testid={`sale-dealer-${car.id}`}>{t(dealerById.get(o.dealerId)!.nameKey)}</p>
    </div>
  );
}
