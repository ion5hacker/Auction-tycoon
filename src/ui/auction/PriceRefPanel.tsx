import { countryById } from '../../data';
import { priceReference } from '../../core/sales/reference';
import { dealerBoard, lotMatches } from '../../core/sales/board';
import { dealerById, staffRoleById } from '../../data';
import { meetsRequires } from '../../core/requires';
import type { Lot } from '../../core/lots/types';
import { t } from '../../i18n';
import { formatPercent, formatYen } from '../../i18n/format';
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
  // Hint to hire an analyst: only where one can be hired and is not yet (then break-even rows appear instead).
  const analystHint = useGame((s) => {
    const role = staffRoleById.get('analyst');
    return !!role && meetsRequires(s.game, role.requires) && !s.game.staff.hired.some((e) => e.roleId === 'analyst');
  });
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
              {r.market < 0.995 && (
                <span class="live-note" data-leader="rival" data-testid={`price-ref-market-${r.countryId}`}>
                  {t('prices.market', { pct: formatPercent(1 - r.market) })}
                </span>
              )}
              {r.freight !== null && <span class="live-note">{t('prices.freight', { amount: formatYen(r.freight) })}</span>}
              {r.breakEven && (
                <span class="live-note" data-testid={`price-ref-breakeven-${r.countryId}`}>
                  {r.breakEven.best > 0
                    ? t('prices.breakEven', { safe: formatYen(r.breakEven.safe), best: formatYen(r.breakEven.best) })
                    : t('prices.noProfit')}
                </span>
              )}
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
          {t('board.matches', { dealer: t(dealerById.get(w.dealerId)!.nameKey) })}
        </p>
      ))}
      {analystHint && <p class="live-note" data-testid="price-ref-analyst-hint">{t('prices.analystHint')}</p>}
      <p class="legend">{t('prices.note')}</p>
    </div>
  );
}
