import { t } from '../i18n';
import { currentTutorialStep } from '../core/tutorial/steps';
import { TABS, useGame } from '../store/gameStore';
import { Icon } from './icons';

export function BottomNav() {
  const tab = useGame((s) => s.tab);
  const setTab = useGame((s) => s.setTab);
  const hint = useGame((s) => currentTutorialStep(s.game)?.tab ?? null);
  const orders = useGame((s) => s.game.orders.open.length);
  return (
    <nav class="bottom-nav">
      {TABS.map((id) => (
        <button
          key={id}
          class={`nav-btn${hint === id && id !== tab ? ' nav-hint' : ''}`}
          aria-current={id === tab ? 'page' : undefined}
          onClick={() => setTab(id)}
        >
          <span class="nav-icon">
            <Icon name={id} />
            {id === 'orders' && orders > 0 && <b class="nav-badge" data-testid="orders-badge">{orders}</b>}
          </span>
          <span>{t(`nav.${id}`)}</span>
        </button>
      ))}
    </nav>
  );
}
