// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { carriers } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { shipping: 'fleet' } }));

const ship = carriers.find((c) => c.own)!;
const own = ship.own!;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

function mount(over = {}) {
  time.now = () => 0;
  useGame.setState({ game: { ...createInitialState('fleet-ui', 0), money: 300_000_000, rank: 6, ...over }, tab: 'shipping', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('флот на экране «Порт»', () => {
  it('на низком ранге купить нельзя, написано что нужно', () => {
    const root = mount({ rank: 2 });
    expect(($(root, `ship-buy-${ship.id}`) as HTMLButtonElement).disabled).toBe(true);
    expect($(root, `ship-need-${ship.id}`)!.textContent).toBe(t('requires.need', { need: t('requires.rank', { rank: 6 }) }));
  });
  it('покупка: списание, загрузка 0 из N, содержание видно; продажа возвращает половину', async () => {
    const root = mount();
    $(root, `ship-buy-${ship.id}`)!.click();
    await vi.waitFor(() => expect($(root, `ship-sell-${ship.id}`)).not.toBeNull());
    expect(useGame.getState().game.money).toBe(300_000_000 - own.buyCost);
    expect($(root, `ship-load-${ship.id}`)!.textContent).toBe(t('fleet.load', { n: 0, cap: own.capacity }));
    expect($(root, 'fleet-upkeep')!.textContent).toBe(t('fleet.upkeep.total', { amount: formatYen(own.upkeepPerDay) }));
    useNav.getState().close('shipping'); // карта — на главном экране «Порта»
    await vi.waitFor(() => expect($(root, `legend-${ship.id}`)).not.toBeNull());
    useNav.getState().open('shipping', 'fleet');
    await vi.waitFor(() => expect($(root, `ship-sell-${ship.id}`)).not.toBeNull()); // легенда карты показывает купленное судно
    $(root, `ship-sell-${ship.id}`)!.click();
    await vi.waitFor(() => expect($(root, `ship-buy-${ship.id}`)).not.toBeNull());
    expect(useGame.getState().game.money).toBe(300_000_000 - own.buyCost + Math.round(own.buyCost / 2));
  });
});
