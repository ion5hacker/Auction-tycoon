// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { useGame, time } from '../store/gameStore';
import { createInitialState } from '../core/state';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';

const $ = (root: Element, id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);

function mount(bankruptcy: { day: number; debt: number } | null) {
  time.now = () => 1_000;
  useGame.setState({ game: { ...createInitialState('bk-ui', 0), bankruptcy }, tab: 'auction', saveEnabled: true });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('экран банкротства', () => {
  it('живая компания — обычная игра', () => {
    const root = mount(null);
    expect($(root, 'bankruptcy')).toBeNull();
    expect(root.querySelector('.bottom-nav')).not.toBeNull();
  });

  it('банкрот: итоги вместо экранов и навигации, долг, копии сохранений', () => {
    const root = mount({ day: 41, debt: 7_250_000 });
    expect($(root, 'bankruptcy')!.textContent).toContain(t('bankrupt.text', { debt: formatYen(7_250_000) }));
    expect($(root, 'bankrupt-summary')!.textContent).toContain('42');
    expect(root.querySelector('.bottom-nav')).toBeNull();
    expect(root.querySelector('[data-testid^=saves]')).not.toBeNull();
  });

  it('«Начать заново» спрашивает ещё раз; «да» — новая игра с нуля, сохранение включено', async () => {
    const root = mount({ day: 41, debt: 7_250_000 });
    $(root, 'bankrupt-new')!.click();
    await new Promise((r) => setTimeout(r, 0));
    $(root, 'bankrupt-no')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(useGame.getState().game.bankruptcy).not.toBeNull();
    $(root, 'bankrupt-new')!.click();
    await new Promise((r) => setTimeout(r, 0));
    $(root, 'bankrupt-yes')!.click();
    const g = useGame.getState().game;
    expect(g.bankruptcy).toBeNull();
    expect(g.sales.stats.deals).toBe(0);
    expect(g.clock.lastRealMs).toBe(1_000);
    expect(useGame.getState().saveEnabled).toBe(true);
    expect(useGame.getState().tab).toBe('office');
  });
});
