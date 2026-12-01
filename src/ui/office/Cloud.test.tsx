// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useCloud } from '../../store/cloudStore';
import { createInitialState } from '../../core/state';
import { setCloud, type CloudController } from '../../cloud/controller';
import { t } from '../../i18n';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'settings' } }));

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
function mount() {
  time.now = () => 0;
  useGame.setState({ game: createInitialState('cloud-ui', 0), tab: 'office', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('панель «Облако»', () => {
  const calls: string[] = [];
  beforeEach(() => {
    calls.length = 0;
    setCloud({ link: async (e: string) => void calls.push(`link:${e}`), signIn: async (e: string) => void calls.push(`in:${e}`), resolve: async (c: string) => void calls.push(`resolve:${c}`) } as unknown as CloudController);
    useCloud.setState({ status: 'off', email: null, conflict: null, notice: null });
  });

  it('пока облако выключено — панели нет; включено — статус и подсказка про почту', async () => {
    const root = mount();
    expect($(root, 'cloud')).toBeNull();
    useCloud.setState({ status: 'ok' });
    await vi.waitFor(() => expect($(root, 'cloud-status')!.textContent).toBe(t('cloud.status.ok')));
  });
  it('кнопки почты активны только для похожего адреса и вызывают контроллер', async () => {
    useCloud.setState({ status: 'ok' });
    const root = mount();
    const input = $(root, 'cloud-input') as HTMLInputElement;
    expect(($(root, 'cloud-link') as HTMLButtonElement).disabled).toBe(true);
    input.value = 'a@b.co';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(($(root, 'cloud-link') as HTMLButtonElement).disabled).toBe(false));
    $(root, 'cloud-link')!.click();
    $(root, 'cloud-signin')!.click();
    expect(calls).toEqual(['link:a@b.co', 'in:a@b.co']);
  });
  it('конфликт: показывает обе сводки и передаёт выбор игрока', async () => {
    const sm = { money: 5_000_000, level: 3, rank: 2, day: 9, deals: 12, updatedAt: 1_700_000_000_000 };
    useCloud.setState({ status: 'ok', conflict: { local: sm, cloud: { ...sm, money: 9_000_000 } } });
    const root = mount();
    expect($(root, 'cloud-conflict')).not.toBeNull();
    $(root, 'cloud-keep-cloud')!.click();
    $(root, 'cloud-keep-local')!.click();
    expect(calls).toEqual(['resolve:cloud', 'resolve:local']);
  });
  it('привязанная почта показана, ввода нет', () => {
    useCloud.setState({ status: 'ok', email: 'x@y.zz' });
    const root = mount();
    expect($(root, 'cloud-email')!.textContent).toBe(t('cloud.linked', { email: 'x@y.zz' }));
    expect($(root, 'cloud-input')).toBeNull();
  });
});
