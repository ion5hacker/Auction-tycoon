// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useNav } from '../../store/navStore';
import { useCloud } from '../../store/cloudStore';
import { useTheme } from '../../store/themeStore';
import { createInitialState } from '../../core/state';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
function mount(tab: 'office' | 'auction' = 'office') {
  time.now = () => 0;
  const game = { ...createInitialState('settings-ui', 0), story: { seen: ['prologue', 'tutorial_first_bid'], queue: [], postcardDay: null } };
  useGame.setState({ game, tab, saveEnabled: false, report: null });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

beforeEach(() => {
  localStorage.clear();
  useNav.setState({ sections: {} });
  useCloud.setState({ status: 'off', email: null });
});

describe('настройки', () => {
  it('шестерёнка в шапке открывает «Настройки» на «Офисе» с любой вкладки', async () => {
    const root = mount('auction');
    $(root, 'open-settings')!.click();
    await vi.waitFor(() => expect($(root, 'theme')).not.toBeNull());
    expect(useGame.getState().tab).toBe('office');
    expect($(root, 'language')).not.toBeNull();
    expect($(root, 'story-settings')).not.toBeNull();
  });

  it('тема: выбор применяется к документу, запоминается на устройстве', async () => {
    const root = mount();
    useNav.getState().open('office', 'settings');
    await vi.waitFor(() => expect($(root, 'theme-paper')).not.toBeNull());
    $(root, 'theme-paper')!.click();
    await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('paper'));
    expect(localStorage.getItem('at.theme')).toBe('paper');
    expect($(root, 'theme-paper')!.getAttribute('aria-pressed')).toBe('true');
    useTheme.getState().setTheme('evening');
  });

  it('плашка «Привяжи почту»: только при анонимном облаке; ведёт в Настройки; закрытая не возвращается', async () => {
    const root = mount();
    expect($(root, 'link-hint')).toBeNull(); // облако выключено
    useCloud.setState({ status: 'ok', email: null });
    await vi.waitFor(() => expect($(root, 'link-hint')).not.toBeNull());
    $(root, 'link-hint-open')!.click();
    await vi.waitFor(() => expect($(root, 'theme')).not.toBeNull());
    useNav.getState().close('office');
    await vi.waitFor(() => expect($(root, 'link-hint-close')).not.toBeNull());
    $(root, 'link-hint-close')!.click();
    await vi.waitFor(() => expect($(root, 'link-hint')).toBeNull());
    expect($(mount(), 'link-hint')).toBeNull();
    localStorage.clear();
    useCloud.setState({ status: 'ok', email: 'a@b.c' });
    expect($(mount(), 'link-hint')).toBeNull(); // почта привязана
  });
});
