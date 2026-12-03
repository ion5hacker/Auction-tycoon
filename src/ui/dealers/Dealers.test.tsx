// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import type { Car } from '../../core/logistics/types';
import { carById, dealers } from '../../data';
import { mkLot } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatCurrency, formatRate, formatYen } from '../../i18n/format';
import { currencyById } from '../../data';

const T0 = 5_000_000;
const RATE = currencyById.get('RUB')!.baseRate;
const yen = (local: number): number => Math.round(local * RATE);
const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const car: Car = {
  id: lot.id, lot, price: 800_000, cost: 900_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
  shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 120_000, insured: false },
};

function setup(over: Partial<GameState> = {}, tab: 'dealers' | 'office' = 'dealers') {
  time.now = () => T0;
  useGame.setState({ game: { ...createInitialState('dealers-ui', T0), money: 1_000_000, garage: [car], ...over }, tab, saveEnabled: true });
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
const flush = () => new Promise((r) => setTimeout(r, 20));
const until = (root: Element, tid: string) => vi.waitFor(() => expect($(root, tid)).not.toBeNull());

describe('экран «Дилеры»', () => {
  beforeEach(() => setup());

  it('нет прибывших машин — подсказка', () => {
    setup({ garage: [] });
    expect($(mount(), 'dealers-empty')!.textContent).toBe(t('dealers.noCars'));
  });

  it('прибывшая машина показывается с кнопкой «Показать дилеру»', () => {
    const root = mount();
    expect($(root, `sellable-${car.id}`)!.textContent).toContain(t(carById.get(lot.modelId)!.nameKey));
    // Первой — кнопка рекомендованного дилера страны; у каждого дилера России своя кнопка.
    expect($(root, `sale-open-${car.id}`)!.textContent).toContain(t('dealers.best'));
    expect(root.querySelectorAll(`[data-testid^="sale-open-${car.id}"]`).length).toBe(dealers.filter((d) => d.countryId === 'russia').length);
  });

  it('машина в пути на экране дилеров не появляется', () => {
    setup({ garage: [{ ...car, status: 'shipping' }] });
    expect($(mount(), `sellable-${car.id}`)).toBeNull();
  });

  it('показать → предложение, потолок не раскрывается', async () => {
    const root = mount();
    click($(root, `sale-open-${car.id}`));
    await until(root, `sale-offer-${car.id}`);
    const o = game().sales.offers[car.id]!;
    expect($(root, `sale-offer-${car.id}`)!.textContent).toBe(t('sale.offer', { amount: formatCurrency(o.offer, 'RUB') }));
    expect($(root, `sale-yen-${car.id}`)!.textContent).toBe(t('sale.yen', { yen: formatYen(yen(o.offer)), rate: formatRate(RATE), code: 'RUB' }));
    expect(root.textContent).not.toContain(formatCurrency(o.ceiling, 'RUB'));
    expect($(root, `sale-rounds-${car.id}`)!.textContent).toBe(t('sale.rounds', { count: 3 }));
  });

  it('принять предложение: деньги, машина ушла, сводка дня и журнал показывают сделку', async () => {
    const root = mount();
    click($(root, `sale-open-${car.id}`));
    await until(root, `sale-accept-${car.id}`);
    const o = game().sales.offers[car.id]!;
    click($(root, `sale-accept-${car.id}`));
    await vi.waitFor(() => expect($(root, `sellable-${car.id}`)).toBeNull());
    expect(game().money).toBe(1_000_000 + yen(o.offer));
    useGame.getState().setTab('office');
    await until(root, 'summary-revenue');
    expect($(root, 'summary-revenue')!.textContent).toBe(formatYen(yen(o.offer)));
    expect($(root, 'summary-totals')!.textContent).toBe(t('summary.totals', { deals: 1, profit: formatYen(yen(o.offer) - 1_020_000) }));
    expect($(root, `journal-${car.id}`)!.textContent).toContain(formatYen(yen(o.offer) - 1_020_000));
  });

  it('просить цену: тратит попытку', async () => {
    const root = mount();
    click($(root, `sale-open-${car.id}`));
    await until(root, `sale-ask-${car.id}`);
    click($(root, `sale-ask-${car.id}`));
    await flush();
    const left = game().sales.offers[car.id]?.roundsLeft;
    expect(left === undefined || left === 2).toBe(true); // либо согласился (сделка), либо попытка потрачена
  });
});

describe('сводка дня на вкладке «Офис»', () => {
  it('пока сделок нет — подсказка и нули', () => {
    setup({ garage: [] }, 'office');
    const root = mount();
    expect($(root, 'journal-empty')!.textContent).toBe(t('summary.empty'));
    expect($(root, 'summary-net')!.textContent).toBe(formatYen(0));
  });
  it('расходы дня показаны отрицательными', () => {
    setup({ garage: [], ledger: [{ atMs: 0, kind: 'purchase', amount: -500_000, carId: 'a' }] }, 'office');
    const root = mount();
    expect($(root, 'summary-purchases')!.textContent).toContain(formatYen(-500_000));
    expect($(root, 'summary-purchases')!.parentElement!.getAttribute('data-sign')).toBe('neg');
  });
});
