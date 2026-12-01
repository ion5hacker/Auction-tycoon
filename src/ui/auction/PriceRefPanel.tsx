import { countryById } from '../../data';
import { priceReference } from '../../core/sales/reference';
import { dealerBoard, lotMatches } from '../../core/sales/board';
import { dealerById } from '../../data';
import type { Lot } from '../../core/lots/types';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/**
 * Price reference for a lot: how far dealers in each open country could go for a car like the sheet says,
 * the cheapest freight there, your past sales of the model, and today's dealer notes the lot fits.
 * Only what the sheet shows: hidden faults stay hidden.
 */
export function PriceRefPanel({ lot }: { lot: Lot }) {
  // A string key: recomputed when something it depends on changes, not on every auction tick.
  const key = useGame((s) => JSON.stringify(priceReference(s.game, lot)));
  const refs = JSON.parse(key) as ReturnType<typeof priceReference>;
  const wantsKey = useGame((s) => JSON.stringify(dealerBoard(s.game).filter((w) => lotMatches(lot, w))));
  const wants = JSON.parse(wantsKey) as ReturnType<typeof dealerBoard>;
  return (
    <div class="panel" data-testid="price-ref">
      <h3 class="limit-title">{t('prices.title')}</h3>
      {refs.length === 0 ? (
        <p class="live-note" data-testid="price-ref-none">{t('prices.none')}</p>
      ) : (
        <ul class="price-ref-list">
          {refs.map((r) => (
            <li key={r.countryId} data-testid={`price-ref-${r.countryId}`}>
              <span class="price-ref-country">{t(countryById.get(r.countryId)!.nameKey)}</span>
              <span class="price-ref-range">{t('prices.range', { low: formatYen(r.low), high: formatYen(r.high) })}</span>
              {r.freight !== null && <span class="live-note">{t('prices.freight', { amount: formatYen(r.freight) })}</span>}
              {r.sold && (
                <span class="live-note" data-testid={`price-ref-sold-${r.countryId}`}>
                  {t('prices.sold', { low: formatYen(r.sold.low), high: formatYen(r.sold.high), count: r.sold.count })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {wants.map((w) => (
        <p key={w.dealerId} class="live-leader" data-leader="player" data-testid={`price-ref-want-${w.dealerId}`}>
          {t('board.matches', { dealer: t(dealerById.get(w.dealerId)!.nameKey), amount: formatYen(w.price) })}
        </p>
      ))}
      <p class="legend">{t('prices.note')}</p>
    </div>
  );
}
