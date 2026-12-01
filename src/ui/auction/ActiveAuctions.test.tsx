// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { applyAction } from '../../core/game';
import { createInitialState, type GameState } from '../../core/state';
import { NO_FILTER } from '../../core/lots/filter';
import { generateLots } from '../../core/lots/generate';
import { auctions, balance } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useAuctionUi } from '../../store/auctionUi';
import { time, useGame } from '../../store/gameStore';

const hall = auctions[0]!;
const T0 = 1_000_000;
const lots = generateLots(hall, 0, 'active-ui');
const [a, b, c] = lots as [(typeof lots)[0], (typeof lots)[0], (typeof lots)[0]];
const $ = (root: Element, id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();
const card = (root: Element, id: string) => root.querySelector(`[data-lot="${id}"]`) as HTMLButtonElement;
const game = () => useGame.getState().game;

function setup(g: GameState) {
  time.now = () => T0;
  useGame.setState({ game: g, tab: 'auction', saveEnabled: true });
  useAuctionUi.setState({ filter: NO_FILTER, selectedLotId: null, batch: null, hallId: hall.id });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const fresh = (rank = 1) => ({ ...createInitialState('active-ui', T0), rank });
const start = (g: GameState, lot: (typeof lots)[0]) => applyAction(g, { type: 'bid.start', lot, hall }).state;

describe('панель «Активные торги»', () => {
  beforeEach(() => setup(start(start(fresh(), a), b)));

  it('карточка на каждые торги, значок на вкладке «Аукцион»', async () => {
    const root = mount();
    await vi.waitFor(() => expect(root.querySelectorAll('.active-card')).toHaveLength(2));
    expect($(root, 'active')!.textContent).toContain(t('active.title', { count: 2 }));
    expect($(root, 'auction-badge')!.textContent).toBe('2');
  });

  it('ставка с карточки — только в своём лоте; лидерство видно', async () => {
    const root = mount();
    await vi.waitFor(() => expect($(root, `active-${b.id}`)).not.toBeNull());
    click($(root, `active-${b.id}`)!.querySelector('[data-testid=active-bid]'));
    await vi.waitFor(() => expect($(root, `active-${b.id}`)!.className).toContain('active-leading'));
    expect(game().bidding.sessions.map((s) => s.leader === 'player')).toEqual([false, true]);
    expect($(root, `active-${b.id}`)!.textContent).toContain(t('bidding.leader.you'));
  });

  it('«Бросить» с карточки и «Следить» открывает лист лота', async () => {
    const root = mount();
    await vi.waitFor(() => expect($(root, `active-${a.id}`)).not.toBeNull());
    click($(root, `active-${a.id}`)!.querySelector('[data-testid=active-drop]'));
    await vi.waitFor(() => expect($(root, `active-${a.id}`)!.textContent).toContain(t('active.dropped')));
    expect($(root, `active-${a.id}`)!.querySelector('[data-testid=active-bid]')).toBeNull();
    click($(root, `active-${a.id}`)!.querySelector('[data-testid=active-watch]'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull());
    expect(useAuctionUi.getState().selectedLotId).toBe(a.id);
  });
});

describe('поручение на несколько лотов', () => {
  const withBidder = () => applyAction(fresh(3), { type: 'staff.hire', roleId: 'bidder' }).state;

  it('без биддера режима нет', () => {
    setup(fresh());
    expect($(mount(), 'batch-start')).toBeNull();
  });

  it('отметить лоты, поднять лимит одному и поручить все разом', async () => {
    setup(start(withBidder(), c)); // по лоту c уже идут торги — его отметить нельзя
    const root = mount();
    click($(root, 'batch-start'));
    await vi.waitFor(() => expect($(root, 'batch')).not.toBeNull());
    expect(card(root, c.id).className).toContain('lot-dim');
    click(card(root, a.id));
    click(card(root, b.id));
    click(card(root, c.id));
    await vi.waitFor(() => expect($(root, `batch-${b.id}`)).not.toBeNull());
    expect($(root, `batch-${c.id}`)).toBeNull();
    expect(card(root, a.id).getAttribute('aria-pressed')).toBe('true');
    expect(useAuctionUi.getState().selectedLotId).toBeNull(); // в режиме выбора лист не открывается
    click($(root, `batch-${b.id}`)!.querySelectorAll('button')[1]!); // +шаг
    await vi.waitFor(() => expect($(root, `batch-${b.id}`)!.textContent).toContain(formatYen(Math.ceil((b.startPrice * 1.3) / hall.bidStep) * hall.bidStep + hall.bidStep)));
    click($(root, 'batch-place'));
    await vi.waitFor(() => expect($(root, 'batch')).toBeNull());
    const base = (l: typeof a) => Math.ceil((l.startPrice * 1.3) / hall.bidStep) * hall.bidStep;
    // поручение либо ждёт в очереди, либо свободный биддер уже взял его в работу (живой тик): лимит тот же
    const limitOf = (id: string) => game().bidder.orders.find((o) => o.lot.id === id)?.limit ?? game().bidding.sessions.find((s) => s.lot.id === id && s.by === 'bidder')?.autoBid?.limit;
    expect([limitOf(a.id), limitOf(b.id)]).toEqual([base(a), base(b) + hall.bidStep]);
  });

  it('больше свободных мест в очереди не отметить', async () => {
    let g = withBidder();
    for (const l of lots.slice(3, 3 + balance.bidder.maxOrders - 1)) g = applyAction(g, { type: 'bidder.place', lot: l, limit: Math.ceil((l.startPrice * 1.3) / hall.bidStep) * hall.bidStep }).state;
    setup(g);
    const root = mount();
    click($(root, 'batch-start'));
    await vi.waitFor(() => expect($(root, 'batch')).not.toBeNull());
    click(card(root, a.id));
    await vi.waitFor(() => expect($(root, `batch-${a.id}`)).not.toBeNull());
    click(card(root, b.id));
    await new Promise((r) => setTimeout(r, 0));
    expect($(root, `batch-${b.id}`)).toBeNull();
    expect(card(root, b.id).className).toContain('lot-dim');
  });
});
