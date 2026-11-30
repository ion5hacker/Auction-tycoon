import { payDelayMs, trustLevelIndex, trustOf } from '../../core/dealers/trust';
import { balance, countryById } from '../../data';
import type { Dealer } from '../../schemas/dealers';
import { t } from '../../i18n';
import { formatDuration } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { Portrait } from './Portrait';

const haggleKey = (raiseShare: number): 'hard' | 'normal' | 'soft' => (raiseShare < 0.35 ? 'hard' : raiseShare > 0.45 ? 'soft' : 'normal');

/** A dealer: portrait, country and currency, character (haggling, payment delay), trust level and bar. */
export function DealerCard({ dealer, testId }: { dealer: Dealer; testId: string }) {
  const game = useGame((s) => s.game);
  const country = countryById.get(dealer.countryId)!;
  const trust = trustOf(game, dealer.id);
  const level = trustLevelIndex(trust);
  const delay = payDelayMs(game, dealer.id, dealer.payDelayMinutes);
  return (
    <div class="panel dealer-card" data-testid={testId}>
      <div class="car-head">
        <Portrait dealerId={dealer.id} label={t(dealer.nameKey)} />
        <span class="lot-main">
          <span class="lot-title">{t(dealer.nameKey)}</span>
          <span class="lot-sub">{t(country.nameKey)} · {country.currency}</span>
        </span>
      </div>
      <p class="live-note">{t(dealer.traitKey)}</p>
      <p class="live-note" data-testid={`haggle-${dealer.id}`}>{t(`dealer.haggle.${haggleKey(dealer.raiseShare)}`)}</p>
      <p class="live-note" data-testid={`pay-${dealer.id}`}>{delay > 0 ? t('dealer.pay.delay', { time: formatDuration(delay) }) : t('dealer.pay.instant')}</p>
      <div class="xp-bar" role="progressbar" aria-valuenow={Math.round((trust / balance.trust.max) * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div class="xp-fill" data-testid={`trust-bar-${dealer.id}`} style={{ width: `${Math.round((trust / balance.trust.max) * 20) * 5}%` }} />
      </div>
      <p class="live-leader" data-leader="player" data-testid={`trust-${dealer.id}`}>
        {t('dealer.trust', { trust, max: balance.trust.max, level: level + 1 })}
      </p>
    </div>
  );
}
