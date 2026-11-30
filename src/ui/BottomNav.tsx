import { t } from '../i18n';
import { TABS, useGame } from '../store/gameStore';
import { Icon } from './icons';

export function BottomNav() {
  const tab = useGame((s) => s.tab);
  const setTab = useGame((s) => s.setTab);
  return (
    <nav class="bottom-nav">
      {TABS.map((id) => (
        <button
          key={id}
          class="nav-btn"
          aria-current={id === tab ? 'page' : undefined}
          onClick={() => setTab(id)}
        >
          <Icon name={id} />
          <span>{t(`nav.${id}`)}</span>
        </button>
      ))}
    </nav>
  );
}
