import { dayOf } from '../../core/clock';
import { daySummary } from '../../core/ledger';
import { balance, carById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/** Office home: summary of the current game day, totals and the latest deals. */
export function DaySummary() {
  const game = useGame((s) => s.game);
  const day = dayOf(game.clock.gameMs, balance.dayLengthMinutes * 60_000);
  const sum = daySummary(game.ledger, day);
  const { deals, profit } = game.sales.stats;
  const rows: [string, number][] = [
    ['purchases', -sum.purchases],
    ['freight', -sum.freight],
    ['salaries', -sum.salaries],
    ['office', -sum.office],
    ['interest', -sum.interest],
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
        <p class="live-note" data-testid="summary-totals">{t('summary.totals', { deals, profit: formatYen(profit) })}</p>
      </div>
      <div class="panel">
        <h2 class="section-title">{t('summary.journal.title')}</h2>
        {game.sales.journal.length === 0 && <p class="live-note" data-testid="journal-empty">{t('summary.empty')}</p>}
        {game.sales.journal.slice(0, 5).map((d) => (
          <p key={d.carId} class="live-note" data-testid={`journal-${d.carId}`} data-sign={d.profit < 0 ? 'neg' : 'pos'}>
            {t('summary.journal.row', { model: t(carById.get(d.modelId)!.nameKey), price: formatYen(d.salePrice), profit: formatYen(d.profit) })}
            {d.fxEffect !== 0 && <> · {t('summary.journal.fx', { amount: formatYen(d.fxEffect) })}</>}
          </p>
        ))}
      </div>
    </section>
  );
}
