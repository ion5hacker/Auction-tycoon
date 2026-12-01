// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState } from '../../core/state';
import { NO_FILTER } from '../../core/lots/filter';
import { generateLots } from '../../core/lots/generate';
import { auctions, staffRoleById } from '../../data';
import { applyAction } from '../../core/game';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';

const T0 = 5_000_000;
const hall = auctions[0]!;
let nowMs = T0;
const lots = generateLots(hall, 0, 'order-ui');
const lot = lots.find((l) => l.reserve === null)!;
const other = lots.find((l) => l.id !== lot.id)!;

/** `busy`: биддер уже ведёт другой лот, поэтому поручение ждёт в очереди. */
function setup(hired: boolean, busy = true) {
  nowMs = T0;
  time.now = () => nowMs;
  let g = { ...createInitialState('order-ui', T0), rank: 3 };
  if (hired) g = applyAction(g, { type: 'staff.hire', roleId: 'bidder' }).state;
  if (busy) g = applyAction(g, { type: 'bid.start', lot: other, hall, by: 'bidder' }).state;
  useGame.setState({ game: g, tab: 'auction', saveEnabled: true });
  useAuctionUi.setState({ filter: NO_FILTER, selectedLotId: lot.id });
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

describe('поручение биддеру в листе лота', () => {
  beforeEach(() => setup(true));

  it('без биддера — подсказка нанять, без кнопки поручения', () => {
    setup(false);
    const root = mount();
    expect($(root, 'order-hire')!.textContent).toBe(t('bidder.hire'));
    expect($(root, 'order-place')).toBeNull();
  });

  it('поручить → очередь, метка на карточке, отмена', async () => {
    const root = mount();
    click($(root, 'order-place'));
    await vi.waitFor(() => expect($(root, 'order-queued')).not.toBeNull());
    expect(game().bidder.orders).toHaveLength(1);
    expect($(root, 'order-queued')!.textContent).toContain(formatYen(game().bidder.orders[0]!.limit));

    useAuctionUi.getState().select(null);
    await vi.waitFor(() => expect($(root, `ordered-${lot.id}`)!.textContent).toBe(t('bidder.card')));

    useAuctionUi.getState().select(lot.id);
    await vi.waitFor(() => expect($(root, 'order-cancel')).not.toBeNull());
    click($(root, 'order-cancel'));
    await vi.waitFor(() => expect($(root, 'order-place')).not.toBeNull());
    expect(game().bidder.orders).toEqual([]);
  });

  it('биддер торгует сам: по таймеру лот получает итог без участия игрока', async () => {
    setup(true, false); // окно свободно — поручение стартует на ближайшем тике
    const root = mount();
    click($(root, 'order-place'));
    await vi.waitFor(() => expect(game().bidder.orders).toHaveLength(1));
    nowMs = T0 + 10 * 60_000;
    useGame.getState().tick(nowMs);
    expect(game().bidder.orders).toEqual([]);
    expect(game().bidding.results[lot.id]).toBeDefined();
    expect(staffRoleById.has('bidder')).toBe(true);
  });
});
