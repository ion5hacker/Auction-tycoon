// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { balance, warehouseById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { shipping: 'warehouses' } }));

const w = warehouseById.get('warehouse_yokohama')!;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

function mount(over = {}) {
  time.now = () => 0;
  useGame.setState({ game: { ...createInitialState('wh-ui', 0), money: 100_000_000, rank: 5, ...over }, tab: 'shipping', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('склады на экране «Порт»', () => {
  it('на низком ранге купить нельзя и написано, что нужно', () => {
    const root = mount({ rank: 1 });
    expect(($(root, `warehouse-buy-${w.id}`) as HTMLButtonElement).disabled).toBe(true);
    expect($(root, `warehouse-need-${w.id}`)!.textContent).toBe(t('requires.need', { need: t('requires.rank', { rank: 5 }) }));
  });
  it('покупка списывает деньги и меняет кнопку на «Продать»; общая аренда видна; продажа возвращает', async () => {
    const root = mount();
    $(root, `warehouse-buy-${w.id}`)!.click();
    await vi.waitFor(() => expect($(root, `warehouse-sell-${w.id}`)).not.toBeNull());
    expect(useGame.getState().game.money).toBe(100_000_000 - w.buyCost);
    expect($(root, 'warehouse-rent')!.textContent).toBe(t('warehouse.rent.total', { amount: formatYen(w.rentPerDay) }));
    $(root, `warehouse-sell-${w.id}`)!.click();
    await vi.waitFor(() => expect($(root, `warehouse-buy-${w.id}`)).not.toBeNull());
    expect(useGame.getState().game.money).toBe(100_000_000 - w.buyCost + Math.round(w.buyCost * balance.office.refundShare));
  });
});
