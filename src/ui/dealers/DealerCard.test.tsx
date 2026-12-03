// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { applyAction } from '../../core/game';
import { payDelayMs } from '../../core/dealers/trust';
import type { Car } from '../../core/logistics/types';
import { balance, dealerById } from '../../data';
import { mkLot } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { dealers: 'dealers' } }));

const T0 = 5_000_000;
const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const bat = dealerById.get('dealer_bat')!;
const toMongolia: Car = { id: lot.id, lot, price: 1, cost: 1_000_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived', shipment: { countryId: 'mongolia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false } };

function setup(over: Partial<GameState>, tab: 'dealers' | 'office' = 'dealers') {
  time.now = () => T0;
  const base = applyAction({ ...{ ...createInitialState('dealer-ui', T0), rank: 3 }, money: 50_000_000 }, { type: 'staff.hire', roleId: 'lawyer' }).state;
  useGame.setState({ game: { ...base, ...over }, tab, saveEnabled: true });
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

describe('карточки дилеров', () => {
  beforeEach(() => vi.useRealTimers());

  it('портрет, характер (торг и оплата), доверие 0 уровня 1', () => {
    setup({});
    const root = mount();
    const c = $(root, 'dealer-card')!;
    expect(c.querySelector('canvas')!.width).toBe(32);
    expect($(root, 'portrait-dealer_vadim')!.getAttribute('aria-label')).toBe(t('dealer.vadim.name'));
    expect($(root, 'haggle-dealer_vadim')!.textContent).toBe(t('dealer.haggle.hard'));
    expect($(root, 'pay-dealer_vadim')!.textContent).toBe(t('dealer.pay.instant'));
    expect($(root, 'trust-dealer_vadim')!.textContent).toBe(t('dealer.trust', { trust: 0, max: balance.trust.max, level: 1 }));
    expect($(root, 'haggle-dealer_bat')!.textContent).toBe(t('dealer.haggle.soft'));
    expect($(root, 'pay-dealer_bat')!.textContent).toBe(t('dealer.pay.delay', { time: formatDuration(4 * 60_000) }));
  });

  it('доверие и уровень растут: полоса и текст; высокий уровень сокращает задержку', () => {
    setup({ trust: { dealer_bat: 55 } });
    const root = mount();
    expect($(root, 'trust-dealer_bat')!.textContent).toBe(t('dealer.trust', { trust: 55, max: balance.trust.max, level: 4 }));
    expect($(root, 'trust-bar-dealer_bat')!.style.width).toBe('55%');
    const delay = payDelayMs(game(), 'dealer_bat', bat.payDelayMinutes);
    expect($(root, 'pay-dealer_bat')!.textContent).toBe(t('dealer.pay.delay', { time: formatDuration(delay) }));
    expect(delay).toBeLessThan(bat.payDelayMinutes * 60_000);
  });

  it('продажа дилеру с задержкой: в панели торга заранее написано, когда заплатит; после сделки долг виден в «Финансах»', async () => {
    setup({ garage: [toMongolia] });
    useNav.setState({ sections: { office: 'finance' } }); // машины на продажу — на главном экране «Дилеров», долг — в «Финансах»
    const root = mount();
    click(root.querySelector(`[data-testid^="sale-open-${lot.id}"][data-dealer="dealer_bat"]`));
    await vi.waitFor(() => expect($(root, `sale-delay-${lot.id}`)).not.toBeNull());
    expect($(root, `sale-delay-${lot.id}`)!.textContent).toBe(t('sale.delay', { time: formatDuration(4 * 60_000) }));
    const before = game().money;
    click($(root, `sale-accept-${lot.id}`));
    await vi.waitFor(() => expect(game().receivables).toHaveLength(1));
    expect(game().money).toBe(before);
    useGame.getState().setTab('office');
    await vi.waitFor(() => expect($(root, `receivable-${lot.id}`)).not.toBeNull());
    const r = game().receivables[0]!;
    expect($(root, `receivable-${lot.id}`)!.textContent).toBe(t('finance.receivable', { amount: formatYen(r.amount), dealer: t('dealer.bat.name'), time: formatDuration(r.dueAtMs - game().clock.gameMs) }));
  });

  it('когда оплата пришла, строка ожидания исчезает', async () => {
    setup({ garage: [toMongolia] });
    useNav.setState({ sections: { office: 'finance' } });
    const root = mount();
    click(root.querySelector(`[data-testid^="sale-open-${lot.id}"][data-dealer="dealer_bat"]`));
    await vi.waitFor(() => expect($(root, `sale-accept-${lot.id}`)).not.toBeNull());
    click($(root, `sale-accept-${lot.id}`));
    await vi.waitFor(() => expect(game().receivables).toHaveLength(1));
    useGame.getState().setTab('office');
    await vi.waitFor(() => expect($(root, `receivable-${lot.id}`)).not.toBeNull());
    const due = game().receivables[0]!.dueAtMs;
    useGame.setState({ game: { ...game(), clock: { ...game().clock, gameMs: due } } });
    useGame.getState().tick(T0 + 1);
    await vi.waitFor(() => expect($(root, `receivable-${lot.id}`)).toBeNull());
  });
});
