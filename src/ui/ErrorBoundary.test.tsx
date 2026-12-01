// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { installGlobalErrorHandlers } from './globalErrors';
import { toastTiming } from './Toast';
import { useGame } from '../store/gameStore';
import { useToast } from '../store/toastStore';
import { createInitialState } from '../core/state';
import { importSave } from '../save/codec';
import { t } from '../i18n';

const broken = vi.hoisted(() => ({ garage: false, moneyBar: false }));
vi.mock('./garage/GarageScreen', () => ({
  GarageScreen: () => {
    if (broken.garage) throw new Error('garage boom');
    return null;
  },
}));
vi.mock('./MoneyBar', () => ({
  MoneyBar: () => {
    if (broken.moneyBar) throw new Error('bar boom');
    return null;
  },
}));

const $ = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[data-testid=${id}]`);
const navTo = (root: HTMLElement, index: number) => (root.querySelectorAll('.nav-btn')[index] as HTMLButtonElement).click();
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

beforeEach(() => {
  broken.garage = false;
  broken.moneyBar = false;
  useGame.setState({ game: createInitialState('crash', 0), tab: 'office', prevTab: 'office', saveEnabled: true });
  useToast.setState({ key: null });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('граница ошибок экрана', () => {
  it('упавший экран не гасит игру: панель «Что-то сломалось», навигация работает', async () => {
    broken.garage = true;
    const root = mount();
    navTo(root, 2); // склад
    await vi.waitFor(() => expect($(root, 'crash')).not.toBeNull());
    expect($(root, 'crash')!.textContent).toContain(t('crash.title'));
    expect(root.querySelectorAll('.nav-btn')).toHaveLength(6);
    expect(console.error).toHaveBeenCalledWith('screen crashed', expect.any(Error));
    navTo(root, 1); // аукцион рисуется заново, без ошибки
    await vi.waitFor(() => expect($(root, 'crash')).toBeNull());
    expect(useGame.getState().tab).toBe('auction');
  });

  it('«Назад» возвращает на предыдущую вкладку', async () => {
    broken.garage = true;
    const root = mount();
    navTo(root, 2);
    await vi.waitFor(() => expect($(root, 'crash-back')).not.toBeNull());
    $(root, 'crash-back')!.click();
    await vi.waitFor(() => expect($(root, 'crash')).toBeNull());
    expect(useGame.getState().tab).toBe('office');
  });

  it('экран починился — после «Назад» и возврата рисуется как обычно', async () => {
    broken.garage = true;
    const root = mount();
    navTo(root, 2);
    await vi.waitFor(() => expect($(root, 'crash')).not.toBeNull());
    broken.garage = false;
    navTo(root, 0);
    await vi.waitFor(() => expect($(root, 'crash')).toBeNull());
    navTo(root, 2);
    await vi.waitFor(() => expect(root.querySelector('[data-tab=garage]')).not.toBeNull());
    expect($(root, 'crash')).toBeNull();
  });

  it('экспорт сейва показывает строку, из которой игра восстанавливается', async () => {
    broken.garage = true;
    const root = mount();
    navTo(root, 2);
    await vi.waitFor(() => expect($(root, 'crash')).not.toBeNull());
    const crash = $(root, 'crash')!;
    $(crash, 'save-export')!.click();
    await vi.waitFor(() => expect($(crash, 'save-code')).not.toBeNull());
    const code = ($(crash, 'save-code') as HTMLTextAreaElement).value;
    expect(code.startsWith('AT1.')).toBe(true);
    expect(importSave(code)).toEqual(useGame.getState().game);
  });

  it('падение вне экрана (верхняя панель) ловит внешняя граница; «Назад» пробует снова', async () => {
    broken.moneyBar = true;
    const root = mount();
    await vi.waitFor(() => expect($(root, 'crash')).not.toBeNull());
    expect(root.querySelector('.nav-btn')).toBeNull();
    broken.moneyBar = false;
    $(root, 'crash-back')!.click();
    await vi.waitFor(() => expect(root.querySelectorAll('.nav-btn')).toHaveLength(6));
  });
});

describe('необработанные ошибки → тост', () => {
  const target = new EventTarget() as unknown as Window;
  installGlobalErrorHandlers(target);

  it('ошибка в обработчике или таймере показывает тост, нажатие закрывает', async () => {
    const root = mount();
    target.dispatchEvent(new ErrorEvent('error', { message: 'x is undefined' }));
    await vi.waitFor(() => expect($(root, 'toast')).not.toBeNull());
    expect($(root, 'toast')!.textContent).toBe(t('toast.error'));
    $(root, 'toast')!.click();
    await vi.waitFor(() => expect($(root, 'toast')).toBeNull());
  });

  it('отклонённый промис тоже; шум ResizeObserver — нет', () => {
    target.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' }));
    expect(useToast.getState().key).toBeNull();
    target.dispatchEvent(new Event('unhandledrejection'));
    expect(useToast.getState().key).toBe('toast.error');
  });

  it('тост скрывается сам', async () => {
    toastTiming.hideAfterMs = 50;
    try {
      const root = mount();
      useToast.getState().show('toast.error');
      await vi.waitFor(() => expect($(root, 'toast')).not.toBeNull());
      await vi.waitFor(() => expect($(root, 'toast')).toBeNull());
    } finally {
      toastTiming.hideAfterMs = 4000;
    }
  });
});
