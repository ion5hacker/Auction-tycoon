// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import type { Car } from '../../core/logistics/types';
import { mkLot } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';

const T0 = 5_000_000;
const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const car: Car = {
  id: lot.id, lot, price: 800_000, cost: 900_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
  shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 120_000, insured: false },
};
const order = { id: 'ord1', dealerId: 'dealer_vadim', carClass: 'hatch', minGrade: '4', price: 1_500_000, createdAtMs: T0, deadlineMs: T0 + 3_600_000, kind: 'desc' as const, lot: null, budget: 0, commission: 0, accepted: true, advance: 0, buyByMs: T0 + 3_600_000 };

function mount(garage: Car[]) {
  time.now = () => T0;
  const s = createInitialState('orders-ui', T0);
  useGame.setState({ game: { ...s, money: 1_000_000, garage, orders: { open: [order], nextId: 2, generatedThroughDay: 0 } }, tab: 'orders', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

describe('заказы дилеров на экране «Дилеры»', () => {
  beforeEach(() => document.body.replaceChildren());
  it('без подходящей машины показывает подсказку, с машиной — кнопку; нажатие продаёт по фиксированной цене', () => {
    const none = mount([]);
    expect($(none, 'order-price-ord1')!.textContent).toBe(t('orders.price', { amount: formatYen(order.price) }));
    expect($(none, 'order-nocar-ord1')).not.toBeNull();
    const root = mount([car]);
    const btn = $(root, `order-fulfill-ord1-${car.id}`)!;
    expect(btn.textContent).toBe(t('orders.fulfill', { amount: formatYen(order.price) }));
    btn.click();
    const g = useGame.getState().game;
    expect(g.orders.open).toEqual([]);
    expect(g.garage).toEqual([]);
    expect(g.money).toBe(1_000_000 + order.price);
  });
});

describe('заказ по лоту', () => {
  it('принять: аванс на счёт, кнопка сдачи появляется только после принятия', async () => {
    time.now = () => T0;
    const lo = { ...order, id: 'ord2', kind: 'lot' as const, lot: { id: car.id, hallId: lot.hallId, number: lot.number, modelId: lot.modelId }, price: 0, budget: 1_000_000, commission: 0.1, accepted: false, buyByMs: T0 + 3_600_000 };
    const s = createInitialState('orders-ui2', T0);
    useGame.setState({ game: { ...s, money: 1_000_000, trust: { dealer_vadim: 50 }, garage: [car], orders: { open: [lo], nextId: 3, generatedThroughDay: 0 } }, tab: 'orders', saveEnabled: false });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<App />, root);
    expect($(root, `order-fulfill-ord2-${car.id}`)).toBeNull(); // пока не принят
    $(root, 'order-accept-ord2')!.click();
    const advance = useGame.getState().game.orders.open[0]!.advance;
    expect(advance).toBeGreaterThan(0);
    expect(useGame.getState().game.money).toBe(1_000_000 + advance);
    await vi.waitFor(() => expect($(root, 'order-advance-ord2')).not.toBeNull());
    expect($(root, `order-fulfill-ord2-${car.id}`)).not.toBeNull();
  });
});


describe('экран «Заказы»', () => {
  it('пусто — подсказка и нет значка; есть заказ — значок на вкладке; «Открыть лот» ведёт в аукцион', async () => {
    const root = mount([]);
    expect($(root, 'orders-badge')!.textContent).toBe('1');
    useGame.setState({ game: { ...useGame.getState().game, orders: { open: [], nextId: 2, generatedThroughDay: 0 } } });
    await vi.waitFor(() => expect($(root, 'orders-empty')).not.toBeNull());
    expect($(root, 'orders-badge')).toBeNull();

    const lo = { ...order, id: 'ord3', kind: 'lot' as const, lot: { id: lot.id, hallId: lot.hallId, number: lot.number, modelId: lot.modelId }, price: 0, budget: 1_000_000, commission: 0.1, accepted: false };
    useGame.setState({ game: { ...useGame.getState().game, orders: { open: [lo], nextId: 4, generatedThroughDay: 0 } } });
    await vi.waitFor(() => expect($(root, 'order-openlot-ord3')).not.toBeNull());
    $(root, 'order-openlot-ord3')!.click();
    expect(useGame.getState().tab).toBe('auction');
  });
});
