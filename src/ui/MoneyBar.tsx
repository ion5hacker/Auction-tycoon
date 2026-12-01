import { t } from '../i18n';
import { formatYen } from '../i18n/format';
import { useGame } from '../store/gameStore';
import { useNav } from '../store/navStore';
import { Icon } from './icons';
import { DayBar } from './DayBar';

export function MoneyBar() {
  const money = useGame((s) => s.game.money);
  const saveEnabled = useGame((s) => s.saveEnabled);
  const setTab = useGame((s) => s.setTab);
  const open = useNav((s) => s.open);
  /** The gear: the Settings section of the office, from any tab. */
  const openSettings = () => {
    open('office', 'settings');
    setTab('office');
  };
  return (
    <header class="money-bar">
      <span class="money-label">{t('money.label')}</span>
      <span class="money-value" data-testid="money">
        {formatYen(money)}
      </span>
      <button class="gear" data-testid="open-settings" aria-label={t('hub.settings')} onClick={openSettings}>
        <Icon name="settings" />
      </button>
      <DayBar />
      {!saveEnabled && <div class="banner">{t('save.corrupt')}</div>}
    </header>
  );
}
