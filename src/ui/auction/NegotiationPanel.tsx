import { useState } from 'preact/hooks';
import { acceptBlock, minOffer, offerBlock } from '../../core/bidding/negotiation';
import { purchaseCost } from '../../core/bidding/cost';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { AmountStepper } from './AmountStepper';

/** Talks with the seller about a lot that missed its reserve. Never shows the reserve itself. */
export function NegotiationPanel({ lotId }: { lotId: string }) {
  const game = useGame((s) => s.game);
  const offer = useGame((s) => s.offer);
  const acceptCounter = useGame((s) => s.acceptCounter);
  const result = game.bidding.results[lotId];
  const neg = result?.negotiation;
  const [value, setValue] = useState<number | null>(null);
  if (!result || !neg) return null;

  if (game.clock.gameMs >= neg.expiresAtMs) {
    return <div class="panel" data-testid="neg-expired">{t('negotiation.expired')}</div>;
  }

  const floor = minOffer({ ...result, negotiation: neg });
  const amount = value ?? neg.counter ?? Math.ceil((floor * 1.1) / neg.bidStep) * neg.bidStep;
  const block = offerBlock(game, lotId, amount);
  const acceptBlocked = neg.counter === null || acceptBlock(game, lotId) !== null;

  return (
    <div class="panel negotiation" data-testid="neg">
      <h3 class="limit-title">{t('negotiation.title')}</h3>
      <p class="live-note">{t('negotiation.hint')}</p>
      <p data-testid="neg-rounds">{t('negotiation.rounds', { count: neg.roundsLeft })}</p>
      {neg.counter !== null && (
        <>
          <p class="live-leader" data-testid="neg-counter">{t('negotiation.counter', { amount: formatYen(neg.counter) })}</p>
          <button class="bid-btn small" data-testid="neg-accept" disabled={acceptBlocked} onClick={() => acceptCounter(lotId)}>
            {t('negotiation.accept', { amount: formatYen(neg.counter) })}
          </button>
        </>
      )}
      <AmountStepper value={amount} step={neg.bidStep} min={floor} onChange={setValue} />
      <button class="bid-btn small" data-testid="neg-offer" disabled={block !== null} onClick={() => offer(lotId, amount)}>
        {t('negotiation.offer', { amount: formatYen(amount) })}
      </button>
      <p class="live-note" data-testid="neg-note">
        {block === 'rounds' || block === 'funds' || block === 'low' || block === 'suspended'
          ? t(`negotiation.blocked.${block}`)
          : t('bidding.cost', { amount: formatYen(purchaseCost(amount, neg.costs)) })}
      </p>
    </div>
  );
}
