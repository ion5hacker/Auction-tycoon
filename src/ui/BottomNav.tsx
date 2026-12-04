import { t } from '../i18n';
import { currentTutorialStep } from '../core/tutorial/steps';
import { TABS, useGame, type Tab } from '../store/gameStore';
import { useNav } from '../store/navStore';
import { Icon } from './icons';

export function BottomNav() {
  const tab = useGame((s) => s.tab);
  const setTab = useGame((s) => s.setTab);
  const closeSection = useNav((s) => s.close);
  // Tapping the current tab again leaves its open section for the menu.
  const go = (id: Tab) => (id === tab ? closeSection(id) : setTab(id));
  const hint = useGame((s) => currentTutorialStep(s.game)?.tab ?? null);
  // Dealer orders plus big-contract offers waiting for an answer (they expire in a few days).
  const orders = useGame((s) => s.game.orders.open.length + s.game.contracts.list.filter((c) => !c.accepted).length);
  const live = useGame((s) => s.game.bidding.sessions.length);
  return (
    <nav class="bottom-nav">
      {TABS.map((id) => (
        <button
          key={id}
          class={`nav-btn${hint === id && id !== tab ? ' nav-hint' : ''}`}
          aria-current={id === tab ? 'page' : undefined}
          onClick={() => go(id)}
        >
          <span class="nav-icon">
            <Icon name={id} />
            {id === 'orders' && orders > 0 && <b class="nav-badge" data-testid="orders-badge">{orders}</b>}
            {id === 'auction' && live > 0 && <b class="nav-badge nav-badge-live" data-testid="auction-badge">{live}</b>}
          </span>
          <span>{t(`nav.${id}`)}</span>
        </button>
      ))}
    </nav>
  );
}
