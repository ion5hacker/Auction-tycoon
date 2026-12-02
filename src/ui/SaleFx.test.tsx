// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { useGame, time } from '../store/gameStore';
import { createInitialState } from '../core/state';
import type { Car } from '../core/logistics/types';
import { mkLot } from '../core/testing/bidKit';
import { t } from '../i18n';
import { formatYen } from '../i18n/format';
import { coinCount, saleFxTiming } from './SaleFx';

const T0 = 5_000_000;
const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const car = (cost: number): Car => ({
  id: lot.id, lot, price: 1, cost, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
  shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 0, insured: false },
});
const $ = (root: Element, id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);

async function sell(cost: number) {
  time.now = () => T0;
  useGame.setState({ game: { ...createInitialState('fx-ui', T0), garage: [car(cost)] }, tab: 'dealers', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  useGame.getState().openSale(lot.id, 'dealer_vadim');
  useGame.getState().acceptOffer(lot.id);
  return root;
}

afterEach(() => {
  saleFxTiming.showMs = 1800;
});

describe('анимация продажи', () => {
  it('монеток: нет при убытке, от 3 до 8 при прибыли', () => {
    expect([-1, 0, 1, 400_000, 700_000, 50_000_000].map(coinCount)).toEqual([0, 0, 3, 3, 4, 8]);
  });

  it('продажа в плюс: штамп «Продано» с прибылью и монетки; сам исчезает', async () => {
    saleFxTiming.showMs = 50;
    const root = await sell(1);
    await vi.waitFor(() => expect($(root, 'sale-fx')).not.toBeNull());
    const profit = useGame.getState().game.sales.journal[0]!.profit;
    expect($(root, 'sale-fx')!.textContent).toBe(t('fx.sold') + formatYen(profit));
    expect(Number($(root, 'sale-fx')!.dataset.coins)).toBe(coinCount(profit));
    expect(root.querySelectorAll('.coin')).toHaveLength(coinCount(profit));
    expect(root.querySelectorAll('.spark')).toHaveLength(4);
    await vi.waitFor(() => expect($(root, 'sale-fx')).toBeNull());
  });

  it('продажа в минус: штамп без монеток', async () => {
    const root = await sell(50_000_000);
    await vi.waitFor(() => expect($(root, 'sale-fx')).not.toBeNull());
    expect(root.querySelectorAll('.coin')).toHaveLength(0);
    expect(root.querySelector('.stamp-loss')).not.toBeNull();
    expect(root.querySelectorAll('.spark')).toHaveLength(0);
  });

  it('догон времени без действия игрока анимацию не запускает', async () => {
    time.now = () => T0;
    useGame.setState({ game: createInitialState('fx-idle', T0), tab: 'office', saveEnabled: false });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<App />, root);
    await new Promise((r) => setTimeout(r, 20));
    useGame.getState().tick(T0 + 60_000);
    await new Promise((r) => setTimeout(r, 20));
    expect($(root, 'sale-fx')).toBeNull();
  });
});
