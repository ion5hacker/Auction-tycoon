import { balance, carById } from '../../data';
import { t } from '../../i18n';
import { formatNumber, formatYen } from '../../i18n/format';
import type { Lot } from '../../core/lots/types';
import { useGame } from '../../store/gameStore';

/** Badge tier by the grade's position in gradeOrder (best first). */
export function gradeTier(grade: string): 'high' | 'mid' | 'low' | 'bad' {
  const i = balance.lots.gradeOrder.indexOf(grade);
  return i < 3 ? 'high' : i < 5 ? 'mid' : i < 7 ? 'low' : 'bad';
}

export function GradeBadge({ grade }: { grade: string }) {
  return <span class={`grade grade-${gradeTier(grade)}`}>{grade}</span>;
}

/** `picked` — batch mode is on (true: the lot is marked for the bidder); `dim` — it cannot be marked. */
export function LotCard({ lot, onOpen, picked, dim }: { lot: Lot; onOpen: (id: string) => void; picked?: boolean | undefined; dim?: boolean }) {
  const model = carById.get(lot.modelId)!;
  const status = useGame((s) => s.game.bidding.results[lot.id]?.status);
  const ordered = useGame((s) => s.game.bidder.orders.some((o) => o.lot.id === lot.id));
  return (
    <button class={`lot-card${picked ? ' lot-picked' : ''}${dim ? ' lot-dim' : ''}`} aria-pressed={picked} onClick={() => onOpen(lot.id)} data-lot={lot.id}>
      <GradeBadge grade={lot.grade} />
      <span class="lot-main">
        <span class="lot-title">{t(model.nameKey)}</span>
        <span class="lot-sub">
          {lot.year} · {formatNumber(lot.mileageKm)} {t('unit.km')}
        </span>
        {!status && ordered && <span class="lot-status status-ordered" data-testid={`ordered-${lot.id}`}>{t('bidder.card')}</span>}
        {status && <span class={`lot-status status-${status}`}>{t(`bidding.status.${status}`)}</span>}
      </span>
      <span class="lot-price">
        <span class="lot-no">{t('auction.lot.number', { n: lot.number })}</span>
        {formatYen(lot.startPrice)}
      </span>
    </button>
  );
}
