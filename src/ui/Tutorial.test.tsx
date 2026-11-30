// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { useGame, time } from '../store/gameStore';
import { createInitialState } from '../core/state';
import { t } from '../i18n';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
function mount(over = {}, tab: 'office' | 'auction' = 'office') {
  time.now = () => 0;
  useGame.setState({ game: { ...createInitialState('tut-ui', 0), ...over }, tab, saveEnabled: false, report: null });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('подсказки обучения', () => {
  it('новая игра: текст первого шага, вкладка «Аукцион» подсвечена; на самой вкладке подсветки нет', () => {
    const root = mount();
    expect($(root, 'tutorial')!.textContent).toContain(t('tutorial.first_bid.text'));
    const navs = [...root.querySelectorAll('.nav-btn')];
    expect(navs.filter((n) => n.classList.contains('nav-hint')).map((n) => n.textContent)).toEqual([t('nav.auction')]);
    const onAuction = mount({}, 'auction');
    expect(onAuction.querySelector('.nav-hint')).toBeNull();
  });
  it('«Пропустить» убирает подсказку и подсветку; после первой сделки подсказки нет сразу', async () => {
    const root = mount();
    $(root, 'tutorial-skip')!.click();
    await vi.waitFor(() => expect($(root, 'tutorial')).toBeNull());
    expect(root.querySelector('.nav-hint')).toBeNull();
    expect($(mount({ sales: { offers: {}, journal: [], stats: { deals: 2, profit: 0 } } }), 'tutorial')).toBeNull();
  });
});
