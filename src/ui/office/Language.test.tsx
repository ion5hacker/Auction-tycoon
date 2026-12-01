// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { setLocale, t } from '../../i18n';
import { storedLocale } from '../../i18n/locale';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'settings' } }));

describe('переключатель языка', () => {
  beforeEach(() => {
    localStorage.clear();
    useGame.setState({ game: createInitialState('t', 0), tab: 'office', saveEnabled: true });
  });
  afterEach(() => {
    setLocale('ru');
    localStorage.clear();
  });

  it('смена языка перерисовывает весь интерфейс и запоминается', async () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<App />, root);
    const navLabels = () => [...root.querySelectorAll('.nav-btn > span:not(.nav-icon)')].map((e) => e.textContent);
    expect(navLabels()[1]).toBe('Аукцион');
    expect(root.querySelector('[data-testid=lang-ru]')!.getAttribute('aria-pressed')).toBe('true');

    (root.querySelector('[data-testid=lang-en]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(navLabels()[1]).toBe('Auction'));
    expect(root.querySelector('[data-testid=lang-en]')!.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('[data-testid=language] .lot-title')!.textContent).toBe(t('lang.title'));
    expect(storedLocale()).toBe('en');
  });
});
