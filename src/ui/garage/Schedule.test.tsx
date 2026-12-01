// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { cheapestRoute } from '../../core/logistics/quote';
import type { Car } from '../../core/logistics/types';
import { baseLot, mkLot } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatDuration, formatPercent, formatYen } from '../../i18n/format';

const T0 = 5_000_000;
const MIN = 60_000;
const id = baseLot.id;
const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const shipment = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 10 * MIN, arrivesAtMs: 15 * MIN, fee: 100_000, insured: false };

function setup(over: Partial<GameState>, tab: 'garage' | 'shipping' | 'dealers') {
  time.now = () => T0;
  const g = createInitialState('sched-ui', T0);
  useGame.setState({ game: { ...g, money: 5_000_000, ...over }, tab, saveEnabled: true });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
const car = (c: Partial<Car>): Car => ({ id, lot, price: 1, cost: 2, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null, ...c });

describe('расписание в интерфейсе', () => {
  beforeEach(() => vi.useRealTimers());

  it('смета показывает ожидание ближайшего рейса, а итог — ожидание плюс дорогу', () => {
    setup({ garage: [car({})], clock: { gameMs: 3 * MIN, lastRealMs: T0, rewindDebtMs: 0 } }, 'garage');
    const root = mount();
    // по умолчанию выбран самый дешёвый маршрут: строки должны совпадать с его сметой
    const { quote } = cheapestRoute(useGame.getState().game, lot.hallId, 'russia')!;
    expect(quote.waitMs).toBeGreaterThan(0);
    expect($(root, `quote-wait-${id}`)!.textContent).toBe(t('garage.quote.wait', { wait: formatDuration(quote.waitMs), travel: formatDuration(quote.travelMs) }));
    expect($(root, `quote-total-${id}`)!.textContent).toBe(t('garage.quote.total', { total: formatYen(quote.total), time: formatDuration(quote.waitMs + quote.travelMs) }));
  });

  it('рейс в слот: «уходит сейчас» без ожидания', () => {
    setup({ garage: [car({})], clock: { gameMs: 0, lastRealMs: T0, rewindDebtMs: 0 } }, 'garage');
    const { quote } = cheapestRoute(useGame.getState().game, lot.hallId, 'russia')!;
    expect($(mount(), `quote-wait-${id}`)!.textContent).toBe(t('garage.quote.now', { travel: formatDuration(quote.travelMs) }));
  });

  it('экран «Порт»: до вылета «ждёт рейс» с обратным отсчётом до отправления', () => {
    setup({ garage: [car({ status: 'shipping', shipment })], clock: { gameMs: 4 * MIN, lastRealMs: T0, rewindDebtMs: 0 } }, 'shipping');
    const root = mount();
    expect($(root, `depart-${id}`)!.textContent).toBe(t('port.waiting', { time: formatDuration(6 * MIN) }));
    expect($(root, `eta-${id}`)!.textContent).toBe(t('port.eta', { time: formatDuration(11 * MIN) }));
  });

  it('после вылета строки ожидания нет', () => {
    setup({ garage: [car({ status: 'shipping', shipment })], clock: { gameMs: 12 * MIN, lastRealMs: T0, rewindDebtMs: 0 } }, 'shipping');
    expect($(mount(), `depart-${id}`)).toBeNull();
  });

  it('прибывшая повреждённая машина: «Порт» и «Дилеры» показывают потерю цены', () => {
    setup({ garage: [car({ status: 'arrived', shipment, damage: 0.07 })], clock: { gameMs: 20 * MIN, lastRealMs: T0, rewindDebtMs: 0 } }, 'shipping');
    expect($(mount(), `damaged-${id}`)!.textContent).toBe(t('port.damaged', { pct: formatPercent(0.07) }));
    setup({ garage: [car({ status: 'arrived', shipment, damage: 0.07 })], clock: { gameMs: 20 * MIN, lastRealMs: T0, rewindDebtMs: 0 } }, 'shipping');
    const root = mount();
    useGame.getState().setTab('dealers');
    return vi.waitFor(() => expect($(root, `sale-open-${id}`)).not.toBeNull()).then(async () => {
      ($(root, `sale-open-${id}`) as HTMLButtonElement).click();
      await vi.waitFor(() => expect($(root, `sale-damaged-${id}`)!.textContent).toBe(t('sale.damaged', { pct: formatPercent(0.07) })));
    });
  });

  it('целая машина: строк о повреждении нет', () => {
    setup({ garage: [car({ status: 'arrived', shipment, damage: 0 })], clock: { gameMs: 20 * MIN, lastRealMs: T0, rewindDebtMs: 0 } }, 'shipping');
    expect($(mount(), `damaged-${id}`)).toBeNull();
  });
});
