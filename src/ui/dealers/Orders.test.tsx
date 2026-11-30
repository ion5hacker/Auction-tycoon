// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import type { Car } from '../../core/logistics/types';
import { mkLot } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';

const T0 = 5_000_000;
const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [] } });
const car: Car = {
  id: lot.id, lot, price: 800_000, cost: 900_000, boughtAtMs: 0, damage: 0, status: 'arrived',
  shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 120_000 },
};
const order = { id: 'ord1', dealerId: 'dealer_vadim', carClass: 'hatch', minGrade: '4', price: 1_500_000, createdAtMs: T0, deadlineMs: T0 + 3_600_000 };

function mount(garage: Car[]) {
  time.now = () => T0;
  const s = createInitialState('orders-ui', T0);
  useGame.setState({ game: { ...s, money: 1_000_000, garage, orders: { open: [order], nextId: 2, generatedThroughDay: 0 } }, tab: 'dealers', saveEnabled: false });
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
