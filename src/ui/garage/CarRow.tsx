import type { ComponentChildren } from 'preact';
import type { Lot } from '../../core/lots/types';
import { carById } from '../../data';
import { t } from '../../i18n';
import { formatNumber } from '../../i18n/format';
import { GradeBadge } from '../auction/LotCard';

/** A car in a list: grade badge, model, year and mileage; actions go in children. */
export function CarRow({ lot, children, testId }: { lot: Lot; children?: ComponentChildren; testId?: string }) {
  const model = carById.get(lot.modelId)!;
  return (
    <div class="panel car-row" data-testid={testId}>
      <div class="car-head">
        <GradeBadge grade={lot.grade} />
        <span class="lot-main">
          <span class="lot-title">{t(model.nameKey)}</span>
          <span class="lot-sub">
            {lot.year} · {formatNumber(lot.mileageKm)} {t('unit.km')}
          </span>
        </span>
      </div>
      {children}
    </div>
  );
}
