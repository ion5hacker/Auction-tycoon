// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { useGame } from '../store/gameStore';
import { createInitialState } from '../core/state';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';

function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('оболочка UI', () => {
  beforeEach(() => {
    useGame.setState({ game: createInitialState('t', 0), tab: 'office', saveEnabled: true });
  });

  it('показывает счётчик денег и 6 вкладок', () => {
    const root = mount();
    expect(root.querySelector('[data-testid=money]')!.textContent).toBe(formatYen(useGame.getState().game.money));
    expect(root.querySelectorAll('.nav-btn')).toHaveLength(6);
  });

  it('вкладки подписаны через t()', () => {
    const labels = [...mount().querySelectorAll('.nav-btn > span:not(.nav-icon)')].map((e) => e.textContent);
    expect(labels).toEqual(['office', 'auction', 'garage', 'shipping', 'dealers', 'orders'].map((k) => t(`nav.${k}`)));
  });

  it('тап по вкладке переключает экран', async () => {
    const root = mount();
    (root.querySelectorAll('.nav-btn')[4] as HTMLButtonElement).click();
    await vi.waitFor(() => expect(root.querySelector('[data-testid="hub-dealers"]')).not.toBeNull());
    expect(root.querySelector('.nav-btn[aria-current=page]')!.textContent).toBe(t('nav.dealers'));
  });

  it('вкладка аукциона показывает экран зала', async () => {
    const root = mount();
    (root.querySelectorAll('.nav-btn')[1] as HTMLButtonElement).click();
    await vi.waitFor(() => expect(root.querySelector('.hall-name')).not.toBeNull());
  });

  it('при недоступном сейве показывает предупреждение', async () => {
    useGame.setState({ saveEnabled: false });
    expect(mount().querySelector('.banner')!.textContent).toBe(t('save.corrupt'));
  });
});
