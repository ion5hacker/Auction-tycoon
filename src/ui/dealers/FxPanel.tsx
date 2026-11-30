import { deviation, rateOf, trend } from '../../core/fx/rates';
import { currencies } from '../../data';
import { t } from '../../i18n';
import { formatPercent, formatRate } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

/** Exchange rates: every foreign currency vs the yen, how far from base and where it is heading. */
export function FxPanel() {
  const game = useGame((s) => s.game);
  return (
    <div class="panel" data-testid="fx">
      <h2 class="section-title">{t('fx.title')}</h2>
      {currencies.filter((c) => c.id !== 'JPY').map((c) => {
        const dev = deviation(game, c.id);
        const tr = trend(game, c.id);
        const devText = Math.abs(dev) < 0.005 ? t('fx.dev.flat') : t(dev > 0 ? 'fx.dev.up' : 'fx.dev.down', { pct: formatPercent(Math.abs(dev)) });
        return (
          <div key={c.id} class="fx-row" data-testid={`fx-${c.id}`} data-sign={dev > 0.005 ? 'pos' : dev < -0.005 ? 'neg' : 'zero'}>
            <span class="lot-title">{t('fx.row', { code: c.id, rate: formatRate(rateOf(game, c.id)) })}</span>
            <span class="lot-sub">{t(c.nameKey)} · {devText} · {t(`fx.trend.${tr > 0 ? 'up' : tr < 0 ? 'down' : 'flat'}`)}</span>
          </div>
        );
      })}
    </div>
  );
}
