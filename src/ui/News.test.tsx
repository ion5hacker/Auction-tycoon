// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { useGame, time } from '../store/gameStore';
import { createInitialState } from '../core/state';
import { t } from '../i18n';

describe('новости', () => {
  it('на «Офисе» видны действующие события и закрытый зал на «Аукционе»; без событий панели нет', () => {
    time.now = () => 0;
    const base = createInitialState('news', 0);
    const set = (active: { id: string; startMs: number; endMs: number }[], tab: 'office' | 'auction') =>
      useGame.setState({ game: { ...base, events: { active, generatedThroughDay: 0 } }, tab, saveEnabled: false });
    const mount = () => {
      const root = document.createElement('div');
      document.body.replaceChildren(root);
      render(<App />, root);
      return root;
    };
    set([], 'office');
    expect(mount().querySelector('[data-testid=news]')).toBeNull();
    set([{ id: 'storm', startMs: 0, endMs: 3_600_000 }], 'office');
    const root = mount();
    expect(root.querySelector('[data-testid=news-storm]')!.textContent).toContain(t('event.storm.name'));
    set([{ id: 'tokyo_closed', startMs: 0, endMs: 3_600_000 }], 'auction');
    expect(mount().querySelector('[data-testid=hall-closed]')!.textContent).toBe(t('hall.closedNow'));
  });
});
