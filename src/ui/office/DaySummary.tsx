import { daySummary } from '../../core/ledger';
import { carById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { ShareDealButton } from '../share/ShareDealButton';
import { gameDay } from '../../core/day';
import { crewWorkLine } from './crewWork';

/** Office home: summary of the current game day, totals and the latest deals. */
export function DaySummary() {
  // Narrow slices: the ledger, the day number and sales — not the whole game (auction ticks leave them alone).
  const ledger = useGame((s) => s.game.ledger);
  const sales = useGame((s) => s.game.sales);
  const day = useGame((s) => gameDay(s.game));
  const sum = daySummary(ledger, day);
  // Team totals are kept for the current game day only (core/systems/crew.ts).
  const crew = useGame((s) => (s.game.crew.day === day ? crewWorkLine(s.game.crew.work) : null));
  const { deals, profit } = sales.stats;
  const neg = (x: number): number => (x === 0 ? 0 : -x); // expenses shown as negative, but never as "-0"
  const rows: [string, number][] = [
    ['purchases', neg(sum.purchases)],
    ['freight', neg(sum.freight)],
    ['salaries', neg(sum.salaries)],
    ['office', neg(sum.office)],
    ['interest', neg(sum.interest)],
    ['storage', neg(sum.storage)],
    ['revenue', sum.revenue],
    ['net', sum.net],
    ['loans', sum.loans],
  ];
  return (
    <section class="garage" data-testid="summary">
      <div class="panel">
        <h2 class="section-title">{t('summary.title')} · {t('summary.day', { day: day + 1 })}</h2>
        <dl class="summary-rows">
          {rows.map(([k, v]) => (
            <div key={k} class="summary-row" data-sign={v < 0 ? 'neg' : v > 0 ? 'pos' : 'zero'}>
              <dt>{t(`summary.${k}`)}</dt>
              <dd data-testid={`summary-${k}`}>{formatYen(v)}</dd>
            </div>
          ))}
        </dl>
        {crew && <p class="live-note" data-testid="summary-crew">{crew}</p>}
        <p class="live-note" data-testid="summary-totals">{t('summary.totals', { deals, profit: formatYen(profit) })}</p>
      </div>
      <div class="panel">
        <h2 class="section-title">{t('summary.journal.title')}</h2>
        {sales.journal.length === 0 && <p class="live-note" data-testid="journal-empty">{t('summary.empty')}</p>}
        {sales.journal.slice(0, 5).map((d) => (
          <p key={d.carId} class="live-note" data-testid={`journal-${d.carId}`} data-sign={d.profit < 0 ? 'neg' : 'pos'}>
            {t('summary.journal.row', { model: t(carById.get(d.modelId)!.nameKey), price: formatYen(d.salePrice), profit: formatYen(d.profit) })}
            {d.fxEffect !== 0 && <> · {t('summary.journal.fx', { amount: formatYen(d.fxEffect) })}</>}
            {' '}
            <ShareDealButton deal={d} journal={sales.journal} />
          </p>
        ))}
      </div>
    </section>
  );
}
