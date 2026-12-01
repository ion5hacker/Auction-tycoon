// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { balance } from '../../data';
import { t } from '../../i18n';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'perks' } }));

const T0 = 5_000_000;
function setup(over: Partial<GameState> = {}) {
  time.now = () => T0;
  useGame.setState({ game: { ...createInitialState('perks-ui', T0), ...over }, tab: 'office', saveEnabled: true });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();
const game = () => useGame.getState().game;

describe('прогресс и перки на вкладке «Офис»', () => {
  beforeEach(() => setup());

  it('уровень 1, шкала опыта пустая, очков нет, все перки выключены', () => {
    const root = mount();
    expect($(root, 'level')!.textContent).toBe(t('progress.level', { level: 1 }));
    expect($(root, 'xp-fill')!.style.width).toBe('0%');
    expect($(root, 'points')!.textContent).toBe(t('progress.points', { count: 0 }));
    expect(($(root, 'perk-buy-quick_hands') as HTMLButtonElement).disabled).toBe(true);
    expect($(root, 'perk-buy-quick_hands')!.textContent).toBe(t('perk.blocked.points'));
  });

  it('шкала опыта растёт к следующему уровню и никогда не показывает 100% до него', () => {
    const need = balance.xpCurve[0]!;
    setup({ xp: need - 1 });
    const w = parseInt($(mount(), 'xp-fill')!.style.width);
    expect(w).toBeLessThan(100);
    expect(w).toBeGreaterThanOrEqual(90);
  });

  it('есть очко: взять перк → очко списано, кнопка «Взято», следующий в цепочке открылся', async () => {
    setup({ level: 3, xp: balance.xpCurve[1]! });
    const root = mount();
    expect($(root, 'points')!.textContent).toBe(t('progress.points', { count: 2 }));
    expect($(root, 'perk-buy-loyal_client')!.textContent).toBe(t('perk.blocked.after'));
    click($(root, 'perk-buy-quick_hands'));
    await vi.waitFor(() => expect($(root, 'perk-buy-quick_hands')!.textContent).toBe(t('perk.owned')));
    expect(game().perks.owned).toEqual(['quick_hands']);
    expect($(root, 'points')!.textContent).toBe(t('progress.points', { count: 1 }));
    expect(($(root, 'perk-buy-loyal_client') as HTMLButtonElement).disabled).toBe(false);
  });

  it('максимальный уровень: опыт без цели', () => {
    setup({ level: balance.xpCurve.length + 1, xp: balance.xpCurve.at(-1)! + 5 });
    expect($(mount(), 'xp')!.textContent).toContain(t('progress.xp.max', { xp: '' }).trim().split(' ')[0]!);
  });
});
