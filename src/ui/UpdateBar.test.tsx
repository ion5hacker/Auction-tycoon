// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { t } from '../i18n';
import { useUpdate } from '../store/updateStore';
import { UpdateBar } from './UpdateBar';

const $ = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-testid=update-bar]');
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<UpdateBar />, root);
  return root;
}

beforeEach(() => useUpdate.setState({ apply: null }));

describe('плашка «Доступна новая версия»', () => {
  it('новой версии нет — плашки нет', () => {
    expect($(mount())).toBeNull();
  });

  it('есть — тонкая кнопка с текстом; нажатие запускает обновление один раз', async () => {
    let finish!: () => void;
    const apply = vi.fn(() => new Promise<void>((r) => (finish = r)));
    useUpdate.setState({ apply });
    const root = mount();
    expect($(root)!.textContent).toBe(t('update.ready') + t('update.apply'));
    $(root)!.click();
    await vi.waitFor(() => expect($(root)!.disabled).toBe(true));
    expect($(root)!.textContent).toContain(t('update.applying'));
    $(root)!.click();
    expect(apply).toHaveBeenCalledTimes(1);
    finish();
  });

  it('обновление не удалось — кнопка снова доступна', async () => {
    useUpdate.setState({ apply: () => Promise.reject(new Error('offline')) });
    const root = mount();
    $(root)!.click();
    await new Promise((r) => setTimeout(r, 0)); // клик → «Сохраняю…» → отказ → снова «Обновить»
    await vi.waitFor(() => expect($(root)!.textContent).toContain(t('update.apply')));
    expect($(root)!.disabled).toBe(false);
  });
});
