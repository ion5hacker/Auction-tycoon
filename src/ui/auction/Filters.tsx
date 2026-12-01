import { balance, makers } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useAuctionUi } from '../../store/auctionUi';

const PRICE_STEPS = [500_000, 1_000_000, 1_500_000, 2_000_000];
const ref = balance.market.referenceYear;
const YEARS = Array.from({ length: 6 }, (_, i) => ref - i * 2);

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: preact.ComponentChildren }) {
  return (
    <label class="filter">
      <span>{label}</span>
      <select class="select" value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
        <option value="">{t('filter.any')}</option>
        {children}
      </select>
    </label>
  );
}

export function Filters() {
  const { filter, setFilter } = useAuctionUi();
  // A year set from elsewhere (a dealer's notice) is kept among the options, so the select shows it.
  const years = filter.minYear !== null && !YEARS.includes(filter.minYear) ? [...YEARS, filter.minYear].sort((a, b) => b - a) : YEARS;
  return (
    <div class="filters">
      <Select label={t('filter.maker')} value={filter.makerId ?? ''} onChange={(v) => setFilter({ makerId: v || null })}>
        {makers.map((m) => (
          <option key={m.id} value={m.id}>{t(m.nameKey)}</option>
        ))}
      </Select>
      <Select label={t('filter.grade')} value={filter.minGrade ?? ''} onChange={(v) => setFilter({ minGrade: v || null })}>
        {balance.lots.gradeOrder.map((g) => (
          <option key={g} value={g}>{g}</option>
        ))}
      </Select>
      <Select label={t('filter.year')} value={String(filter.minYear ?? '')} onChange={(v) => setFilter({ minYear: v ? Number(v) : null })}>
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </Select>
      <Select label={t('filter.price')} value={String(filter.maxPrice ?? '')} onChange={(v) => setFilter({ maxPrice: v ? Number(v) : null })}>
        {PRICE_STEPS.map((p) => (
          <option key={p} value={p}>{formatYen(p)}</option>
        ))}
      </Select>
    </div>
  );
}
