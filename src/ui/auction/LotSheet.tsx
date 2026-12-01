import { carById } from '../../data';
import { t } from '../../i18n';
import { formatNumber, formatYen } from '../../i18n/format';
import type { Lot } from '../../core/lots/types';
import { BodyDiagram } from './BodyDiagram';
import { CarSideView } from './CarSideView';
import { bodyColorOf } from '../../core/lots/color';
import { GradeBadge } from './LotCard';
import { LiveBidPanel } from './LiveBidPanel';
import { RemarksPanel } from './RemarksPanel';
import { PriceRefPanel } from './PriceRefPanel';
import { InspectorPanel } from './InspectorPanel';
import { BidderOrderPanel } from './BidderOrderPanel';

/** Auction sheet. The reserve and the true condition (lot.hidden) are intentionally never shown here. */
export function LotSheet({ lot, onBack }: { lot: Lot; onBack: () => void }) {
  const model = carById.get(lot.modelId)!;
  return (
    <section class="sheet" data-testid="sheet">
      <button class="btn" onClick={onBack}>
        {t('auction.back')}
      </button>
      <LiveBidPanel lot={lot} />
      <BidderOrderPanel lot={lot} />
      <div class="panel">
        <h2 class="sheet-title">{t('auction.sheet.title')}</h2>
        <CarSideView lot={lot} />
        <p class="sheet-model">
          {t(model.nameKey)}
        </p>
        <dl class="sheet-grid">
          <dt>{t('auction.lot.number', { n: lot.number })}</dt>
          <dd>{formatYen(lot.startPrice)}</dd>
          <dt>{t('auction.sheet.year')}</dt>
          <dd>{lot.year}</dd>
          <dt>{t('auction.sheet.mileage')}</dt>
          <dd>
            {formatNumber(lot.mileageKm)} {t('unit.km')}
          </dd>
          <dt>{t('auction.sheet.grade')}</dt>
          <dd>
            <GradeBadge grade={lot.grade} />
          </dd>
          <dt>{t('auction.sheet.interior')}</dt>
          <dd>{lot.interiorGrade}</dd>
          <dt>{t('auction.sheet.color')}</dt>
          <dd data-testid="sheet-color">{t(`color.${bodyColorOf(lot).id}`)}</dd>
        </dl>
      </div>
      <RemarksPanel lot={lot} />
      <InspectorPanel lot={lot} />
      <PriceRefPanel lot={lot} />
      <div class="panel">
        <BodyDiagram defects={lot.defects} />
        {lot.defects.length === 0 ? (
          <p>{t('auction.sheet.noDefects')}</p>
        ) : (
          <ul class="defect-list">
            {lot.defects.map((d, i) => (
              <li key={i}>
                <b>{d.code}</b> {t(`defect.${d.code[0]}`)} · {t(`zone.${d.zone}`)}
              </li>
            ))}
          </ul>
        )}
        <p class="legend">{t('auction.sheet.legend')}</p>
      </div>
    </section>
  );
}
