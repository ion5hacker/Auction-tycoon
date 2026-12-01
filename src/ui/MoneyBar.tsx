import { t } from '../i18n';
import { formatYen } from '../i18n/format';
import { useGame } from '../store/gameStore';
import { DayBar } from './DayBar';

export function MoneyBar() {
  const money = useGame((s) => s.game.money);
  const saveEnabled = useGame((s) => s.saveEnabled);
  return (
    <header class="money-bar">
      <span class="money-label">{t('money.label')}</span>
      <span class="money-value" data-testid="money">
        {formatYen(money)}
      </span>
      <DayBar />
      {!saveEnabled && <div class="banner">{t('save.corrupt')}</div>}
    </header>
  );
}
