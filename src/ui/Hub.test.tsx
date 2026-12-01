// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { createInitialState, type GameState } from '../core/state';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';
import { time, useGame } from '../store/gameStore';
import { useNav } from '../store/navStore';

const broken = vi.hoisted(() => ({ staff: false }));
vi.mock('./office/StaffPanel', () => ({
  StaffPanel: () => {
    if (broken.staff) throw new Error('staff boom');
    return null;
  },
}));

const $ = (root: Element, id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();
function mount(over: Partial<GameState> = {}, tab: 'office' | 'dealers' | 'shipping' = 'office') {
  time.now = () => 1_000_000;
  useGame.setState({ game: { ...createInitialState('hub', 1_000_000), ...over }, tab, saveEnabled: true });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

beforeEach(() => {
  useNav.setState({ sections: {} });
  broken.staff = false;
});

describe('меню вместо списков', () => {
  it('«Офис»: сцена и сводка дня на месте, разделы — кнопками; панелей разделов на главном нет', () => {
    const root = mount();
    expect($(root, 'scene')).not.toBeNull();
    expect($(root, 'summary')).not.toBeNull();
    for (const id of ['quests', 'rank', 'perks', 'staff', 'office', 'finance', 'rivals', 'settings']) expect($(root, `open-${id}`), id).not.toBeNull();
    expect($(root, 'staff')).toBeNull();
    expect($(root, 'cloud')).toBeNull();
  });

  it('раздел открывается своим экраном и закрывается «Назад»', async () => {
    const root = mount();
    click($(root, 'open-staff'));
    await vi.waitFor(() => expect($(root, 'section-staff')).not.toBeNull());
    expect($(root, 'section-staff')!.textContent).toContain(t('hub.staff'));
    expect($(root, 'summary')).toBeNull();
    click($(root, 'section-back'));
    await vi.waitFor(() => expect($(root, 'hub-office')).not.toBeNull());
  });

  it('повторное нажатие на текущую вкладку возвращает в меню; раздел другой вкладки помнится', async () => {
    const root = mount();
    useNav.setState({ sections: { office: 'perks', dealers: 'fx' } });
    await vi.waitFor(() => expect($(root, 'section-perks')).not.toBeNull());
    click(root.querySelectorAll('.nav-btn')[0]!);
    await vi.waitFor(() => expect($(root, 'hub-office')).not.toBeNull());
    click(root.querySelectorAll('.nav-btn')[4]!);
    await vi.waitFor(() => expect($(root, 'section-fx')).not.toBeNull());
  });

  it('значки «нужно сделать»: свободные очки перков, просроченный кредит', () => {
    const loan = { id: 'loan-1', bankId: 'small_bank', principal: 1_000_000, takenDay: 0, dueDay: 0, rate: 0.02 } as unknown as GameState['loans']['items'][number];
    const root = mount({ level: 3, loans: { items: [loan], taken: 1, paidThroughDay: 0 }, clock: { gameMs: 3 * 20 * 60_000, lastRealMs: 1_000_000, rewindDebtMs: 0 } });
    expect($(root, 'badge-perks')!.textContent).toBe('2');
    expect($(root, 'badge-finance')!.textContent).toBe('1');
    expect($(root, 'badge-staff')).toBeNull();
  });

  it('«Дилеры» и «Порт» тоже меню: машины на продажу и карта — сверху, остальное — разделы', () => {
    const dealers = mount({}, 'dealers');
    expect($(dealers, 'dealers-empty')).not.toBeNull();
    for (const id of ['dealers', 'fx', 'branches']) expect($(dealers, `open-${id}`), id).not.toBeNull();
    const port = mount({}, 'shipping');
    expect(port.querySelector('canvas')).not.toBeNull();
    for (const id of ['warehouses', 'fleet']) expect($(port, `open-${id}`), id).not.toBeNull();
  });

  it('упал раздел — «Назад» на панели сбоя возвращает в меню вкладки', async () => {
    broken.staff = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const root = mount();
    useNav.setState({ sections: { office: 'staff' } });
    await vi.waitFor(() => expect($(root, 'crash')).not.toBeNull());
    broken.staff = false;
    click($(root, 'crash-back'));
    await vi.waitFor(() => expect($(root, 'hub-office')).not.toBeNull());
    expect(useGame.getState().tab).toBe('office');
    err.mockRestore();
  });

  it('сводка дня: пустые строки — «0 ¥», а не «−0 ¥» (баг: минус нуля)', () => {
    const root = mount();
    for (const k of ['purchases', 'freight', 'salaries', 'office', 'interest']) expect($(root, `summary-${k}`)!.textContent, k).toBe(formatYen(0));
  });

  it('на главном «Офиса» сетка разделов выше сводки дня (видна без прокрутки)', () => {
    const root = mount();
    const grid = root.querySelector('.hub-grid')!;
    const summary = $(root, 'summary')!;
    expect(grid.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
