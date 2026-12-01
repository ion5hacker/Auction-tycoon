import type { ComponentChildren } from 'preact';
import { t } from '../i18n';
import type { Tab } from '../store/gameStore';
import { useNav } from '../store/navStore';

export interface HubSection {
  id: string;
  titleKey: string;
  /** "To do / available" count for the menu button; 0 or absent — no badge. */
  badge?: number;
  /** Rendered only while the section is open. */
  content: () => ComponentChildren;
}

/**
 * A main screen as a hub: the head (what matters every time), a grid of section buttons, then the foot (longer
 * reading, below the menu so the buttons stay in reach); a section opens
 * as its own screen with "Back". Only the open section is mounted, so hidden panels cost nothing.
 */
export function Hub({ tab, head, foot, sections }: { tab: Tab; head?: ComponentChildren; foot?: ComponentChildren; sections: readonly HubSection[] }) {
  const openId = useNav((s) => s.sections[tab]);
  const open = useNav((s) => s.open);
  const close = useNav((s) => s.close);
  const current = sections.find((s) => s.id === openId);

  if (current) {
    return (
      <section class="garage hub-section" data-testid={`section-${current.id}`}>
        <div class="hub-bar">
          <button class="btn small" data-testid="section-back" onClick={() => close(tab)}>{t('hub.back')}</button>
          <h2 class="section-title">{t(current.titleKey)}</h2>
        </div>
        {current.content()}
      </section>
    );
  }

  return (
    <section class="garage" data-testid={`hub-${tab}`}>
      {head}
      <nav class="hub-grid" aria-label={t('hub.sections')}>
        {sections.map((s) => (
          <button key={s.id} class="btn hub-btn" data-testid={`open-${s.id}`} onClick={() => open(tab, s.id)}>
            <span>{t(s.titleKey)}</span>
            {(s.badge ?? 0) > 0 && <b class="nav-badge hub-badge" data-testid={`badge-${s.id}`}>{s.badge}</b>}
          </button>
        ))}
      </nav>
      {foot}
    </section>
  );
}
