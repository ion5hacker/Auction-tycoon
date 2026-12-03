// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { cheapestRoute } from '../../core/logistics/quote';
import { auctions } from '../../data';
import { baseLot, mkLot, QUIET } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';

const T0 = 5_000_000;
let nowMs = T0;
const COST = 260_000;
const BEST = cheapestRoute(createInitialState('garage-ui', T0), auctions[0]!.id, 'russia')!;
const FEE = BEST.quote.total;
const SHIP_MS = BEST.quote.travelMs;
const id = baseLot.id;

function setup(over: Partial<GameState> = {}) {
  nowMs = T0;
  time.now = () => nowMs;
  const g = createInitialState('garage-ui', T0);
  useGame.setState({
    game: { ...g, purchases: [{ lot: mkLot(QUIET), price: 200_000, cost: COST, wonAtMs: 0 }], ...over },
    tab: 'garage',
    saveEnabled: true,
  });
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

describe('экран «Склад»', () => {
  beforeEach(() => setup());

  it('пусто — подсказка', () => {
    setup({ purchases: [] });
    expect($(mount(), 'garage-empty')!.textContent).toBe(t('garage.empty'));
  });

  it('неоплаченная покупка показана с ценой, суммой со сборами и кнопкой оплаты', () => {
    const root = mount();
    expect($(root, `unpaid-${id}`)!.textContent).toContain(t('garage.price', { price: formatYen(200_000), cost: formatYen(COST) }));
    expect($(root, `pay-${id}`)!.textContent).toBe(t('garage.pay', { amount: formatYen(COST) }));
  });

  it('оплата списывает деньги и переносит машину в «На складе»', async () => {
    const root = mount();
    const before = game().money;
    click($(root, `pay-${id}`));
    await vi.waitFor(() => expect($(root, `stock-${id}`)).not.toBeNull());
    expect(game().money).toBe(before - COST);
    expect($(root, `unpaid-${id}`)).toBeNull();
    expect($(root, `quote-total-${id}`)!.textContent).toBe(t('garage.quote.total', { total: formatYen(FEE), time: formatDuration(SHIP_MS) }));
  });

  it('не хватает денег — кнопка оплаты заблокирована с пояснением', () => {
    setup({ money: COST - 1 });
    const btn = $(mount(), `pay-${id}`) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe(t('garage.pay.noFunds'));
  });

  it('отправка списывает фрахт и убирает машину со склада в «Порт»', async () => {
    const root = mount();
    click($(root, `pay-${id}`));
    await vi.waitFor(() => expect($(root, `ship-${id}`)).not.toBeNull());
    const before = game().money;
    click($(root, `ship-${id}`));
    await vi.waitFor(() => expect(game().garage[0]!.status).toBe('shipping'));
    expect(game().money).toBe(before - FEE);
    expect($(root, 'garage-empty')).not.toBeNull(); // со склада уехала
  });

  it('не хватает денег на отправку — кнопка заблокирована', () => {
    const car = { id, lot: mkLot(QUIET), price: 1, cost: 2, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage' as const, shipment: null };
    setup({ purchases: [], garage: [car], money: FEE - 1 });
    const btn = $(mount(), `ship-${id}`) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe(t('garage.ship.noFunds'));
  });
});

describe('экран «Порт»', () => {
  const shipping = (arrivesAt: number): Partial<GameState> => ({
    purchases: [],
    clock: { gameMs: 0, lastRealMs: T0, rewindDebtMs: 0 },
    garage: [
      { id, lot: mkLot(QUIET), price: 1, cost: 2, boughtAtMs: 0, damage: 0, seized: null, status: 'shipping', shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: arrivesAt, fee: FEE, insured: false } },
    ],
  });
  beforeEach(() => setup());

  it('пусто — подсказка', () => {
    setup({ purchases: [] });
    useGame.setState({ tab: 'shipping' });
    expect($(mount(), 'port-empty')!.textContent).toBe(t('port.empty'));
  });

  it('в пути: страна, обратный отсчёт; по таймеру машина «прибывает» без перезагрузки', async () => {
    setup(shipping(SHIP_MS));
    useGame.setState({ tab: 'shipping' });
    const root = mount();
    expect($(root, `eta-${id}`)!.textContent).toBe(t('port.eta', { time: formatDuration(SHIP_MS) }));
    nowMs = T0 + SHIP_MS - 60_000; // осталась минута
    useGame.getState().tick(nowMs);
    await vi.waitFor(() => expect($(root, `eta-${id}`)!.textContent).toBe(t('port.eta', { time: '1:00' })));

    nowMs = T0 + SHIP_MS + 1000;
    useGame.getState().tick(nowMs);
    await vi.waitFor(() => expect($(root, `arrived-${id}`)).not.toBeNull());
    expect($(root, `arrived-${id}`)!.textContent).toContain(t('port.arrived', { in: t('country.russia.in') }));
    expect($(root, `transit-${id}`)).toBeNull();
  });

  it('шкала не показывает 100%, пока судно не прибыло (за 12 с до конца — не полная)', () => {
    setup(shipping(SHIP_MS));
    useGame.setState({ tab: 'shipping' });
    const root = mount();
    const width = () => ($(root, `bar-${id}`) as HTMLElement).style.width;
    expect(width()).toBe('0%');
    nowMs = T0 + SHIP_MS - 12_000; // осталось 12 из 300 с
    useGame.getState().tick(nowMs);
    return vi.waitFor(() => expect(width()).toBe('95%'));
  });

  it('вернулся после долгого отсутствия: судно уже прибыло', async () => {
    setup(shipping(SHIP_MS));
    useGame.setState({ tab: 'shipping' });
    const root = mount();
    nowMs = T0 + 6 * 3_600_000; // вернулся через 6 часов; boot() делает tick(now)
    useGame.getState().tick(nowMs);
    await vi.waitFor(() => expect($(root, `arrived-${id}`)).not.toBeNull());
  });

  it('подготовка: кнопка со сметой; в работе — остаток времени, отправки нет; потом оценка выше', async () => {
    const lot = { ...mkLot(QUIET), grade: '4', hidden: { ...mkLot(QUIET).hidden, trueGrade: '4' } };
    const car = { id, lot, price: 200_000, cost: COST, boughtAtMs: 0, damage: 0, status: 'in_garage' as const, shipment: null, seized: null };
    setup({ purchases: [], garage: [car] });
    const root = mount();
    expect($(root, `repair-${id}`)!.textContent).toContain('4 → 4.5');
    click($(root, `repair-${id}`));
    await vi.waitFor(() => expect($(root, `repairing-${id}`)).not.toBeNull());
    expect($(root, `ship-${id}`)).toBeNull();
    nowMs += 2 * 24 * 3_600_000;
    useGame.getState().tick(nowMs);
    await vi.waitFor(() => expect(game().garage[0]!.lot.grade).toBe('4.5'));
  });
});


describe('хранение на карточке машины', () => {
  it('в бесплатные дни — сколько осталось; потом — цена дня и набежавшее, и оно входит в итог отправки', async () => {
    const { balance } = await import('../../data');
    const DAY = balance.dayLengthMinutes * 60_000;
    const g = createInitialState('garage-ui', T0);
    const gameMs = g.clock.gameMs;
    const stock = (idleSinceMs: number) => ({ id, lot: mkLot(QUIET), price: 200_000, cost: COST, boughtAtMs: 0, idleSinceMs, damage: 0, seized: null, status: 'in_garage' as const, shipment: null });
    setup({ purchases: [], garage: [stock(gameMs)] });
    let root = mount();
    expect($(root, `storage-${id}`)!.textContent).toBe(t('storage.grace', { days: 0, left: balance.storage.freeDays, rate: formatYen(balance.storage.japanPerDay) }));
    setup({ purchases: [], garage: [stock(gameMs - (balance.storage.freeDays + 2) * DAY)] });
    root = mount();
    const due = 2 * balance.storage.japanPerDay;
    expect($(root, `storage-${id}`)!.textContent).toBe(t('storage.paid', { days: balance.storage.freeDays + 2, rate: formatYen(balance.storage.japanPerDay), due: formatYen(due) }));
    expect($(root, `quote-storage-${id}`)!.textContent).toBe(t('garage.quote.storage', { amount: formatYen(due) }));
  });
});

describe('контейнер на складе', () => {
  const stock = (cid: string) => ({ id: cid, lot: mkLot({ ...QUIET, id: cid }), price: 200_000, cost: COST, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage' as const, shipment: null });
  it('в контейнер → панель «в сборке» с местами; вынуть; отправить неполным', () => {
    setup({ purchases: [], rank: 3, garage: [stock('k1'), stock('k2')] });
    let root = mount();
    click($(root, 'container-load-k1'));
    root = mount();
    const box = game().containers.open[0]!;
    expect(box.carIds).toEqual(['k1']);
    expect($(root, `container-slots-${box.id}`)!.textContent).toBe(t('container.slots', { n: 1, slots: 4 }));
    expect($(root, 'stock-k1')).toBeNull(); // машина в контейнере — не в списке к отправке
    click($(root, 'container-load-k2'));
    root = mount();
    click($(root, 'container-unload-k2'));
    root = mount();
    expect(game().containers.open[0]!.carIds).toEqual(['k1']);
    click($(root, `container-send-${box.id}`));
    expect(game().containers.open).toHaveLength(0);
    expect(game().garage.find((c) => c.id === 'k1')!.status).toBe('shipping');
  });
  it('на ранге 1 контейнеров нет', () => {
    setup({ purchases: [], garage: [stock('k1')] });
    expect($(mount(), 'container-load-k1')).toBeNull();
  });
});
