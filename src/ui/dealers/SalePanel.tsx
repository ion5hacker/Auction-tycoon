import { useState } from 'preact/hooks';
import { askBlock } from '../../core/systems/dealers';
import { dealerPayDelayMs } from '../../core/dealers/trust';
import { askStepOf, rateOf, toYen } from '../../core/fx/rates';
import type { Car } from '../../core/logistics/types';
import { dealerById } from '../../data';
import { fraudLoss } from '../../core/sales/pricing';
import { t } from '../../i18n';
import { formatCurrency, formatDuration, formatPercent, formatRate, formatYen } from '../../i18n/format';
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

  const delayMs = dealerPayDelayMs(game, dealerById.get(o.dealerId)!);
  const step = askStepOf(o.currency);
  const money = (v: number) => formatCurrency(v, o.currency);
  const amount = Math.max(value ?? o.offer + step * 10, o.offer + step);
  const block = askBlock(game, car.id, amount);
  /** Profit in yen at today's rate: rates are never fixed, so by the time of the sale it may change. */
  const profit = (price: number) => toYen(game, o.currency, price) - car.cost - (car.shipment?.fee ?? 0);
  return (
    <div class="sale" data-testid={`sale-${car.id}`}>
      <p class="live-leader" data-leader="player" data-testid={`sale-offer-${car.id}`}>
        {t('sale.offer', { amount: money(o.offer) })}
      </p>
      {car.damage > 0 && <p class="live-note" data-sign="neg" data-testid={`sale-damaged-${car.id}`}>{t('sale.damaged', { pct: formatPercent(car.damage) })}</p>}
      {o.found && <p class="live-note" data-testid={`sale-found-${car.id}`}>{t('sale.found')}</p>}
      {o.found && car.lot.hidden.fraud && (
        <p class="live-note" data-sign="neg" data-testid={`sale-fraud-${car.id}`}>
          {t('sale.fraud', { what: t(`fraud.${car.lot.hidden.fraud}`), pct: formatPercent(fraudLoss(car.lot)) })}
        </p>
      )}
      {o.currency !== 'JPY' && (
        <p class="live-note" data-testid={`sale-yen-${car.id}`}>{t('sale.yen', { yen: formatYen(toYen(game, o.currency, o.offer)), rate: formatRate(rateOf(game, o.currency)), code: o.currency })}</p>
      )}
      <p class="live-note">{t('sale.profit', { amount: formatYen(profit(o.offer)) })}</p>
      {delayMs > 0 && <p class="live-note" data-testid={`sale-delay-${car.id}`}>{t('sale.delay', { time: formatDuration(delayMs) })}</p>}
      <button class="bid-btn small" data-testid={`sale-accept-${car.id}`} onClick={() => accept(car.id)}>
        {t('sale.accept', { amount: money(o.offer) })}
      </button>
      <p data-testid={`sale-rounds-${car.id}`}>{t('sale.rounds', { count: o.roundsLeft })}</p>
      <AmountStepper value={amount} step={step} min={o.offer + step} onChange={setValue} currency={o.currency} />
      <button class="bid-btn small" data-testid={`sale-ask-${car.id}`} disabled={block !== null} onClick={() => ask(car.id, amount)}>
        {t('sale.ask', { amount: money(amount) })}
      </button>
      <p class="live-note">{block === 'rounds' || block === 'low' ? t(`sale.blocked.${block}`) : t('sale.hint')}</p>
      <p class="live-note" data-testid={`sale-dealer-${car.id}`}>{t(dealerById.get(o.dealerId)!.nameKey)}</p>
    </div>
  );
}
