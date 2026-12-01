// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { AuctionScreen } from './AuctionScreen';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState } from '../../core/state';
import { NO_FILTER } from '../../core/lots/filter';
import { generateLots } from '../../core/lots/generate';
import { auctions } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';

const hall = auctions[0]!;
const T0 = 1_000_000;
let nowMs = T0;
const lot = generateLots(hall, 0, 'live-ui')[0]!;

function setup(money?: number) {
  nowMs = T0;
  time.now = () => nowMs;
  const g = createInitialState('live-ui', T0);
  useGame.setState({ game: money === undefined ? g : { ...g, money }, saveEnabled: true });
  useAuctionUi.setState({ filter: NO_FILTER, selectedLotId: lot.id });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<AuctionScreen />, root);
  return root;
}
const $ = (root: Element, id: string) => root.querySelector(`[data-testid=${id}]`) as HTMLElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();

describe('панель живых торгов', () => {
  beforeEach(setup);

  it('до входа — кнопка «Участвовать», ни цены, ни таймера', () => {
    const root = mount();
    expect($(root, 'enter')!.textContent).toBe(t('bidding.enter'));
    expect($(root, 'live')).toBeNull();
  });

  it('вход запускает торги: цена = старт, таймер идёт, кнопка ставки активна', async () => {
    const root = mount();
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull());
    expect($(root, 'price')!.textContent).toBe(formatYen(lot.startPrice));
    expect($(root, 'timer')!.textContent).toBe(t('bidding.timer', { sec: lot.seconds }));
    expect(($(root, 'bid') as HTMLButtonElement).disabled).toBe(false);
    expect($(root, 'bid')!.textContent).toBe(t('bidding.bid', { amount: formatYen(lot.startPrice) }));
  });

  it('ставка делает игрока лидером и блокирует кнопку до перебивки', async () => {
    const root = mount();
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'bid')).not.toBeNull());
    click($(root, 'bid'));
    await vi.waitFor(() => expect(root.querySelector('.live-leader')!.getAttribute('data-leader')).toBe('player'));
    expect(($(root, 'bid') as HTMLButtonElement).disabled).toBe(true);
    expect(root.querySelector('.live-note')!.textContent).toBe(t('bidding.blocked.leading'));
  });

  it('по истечении времени показывается итог, а карточка в списке получает статус', async () => {
    const root = mount();
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'bid')).not.toBeNull());
    nowMs = T0 + 120_000; // далеко за дедлайн
    useGame.getState().tick(nowMs);
    await vi.waitFor(() => expect($(root, 'result')).not.toBeNull());
    const status = useGame.getState().game.bidding.results[lot.id]!.status;
    expect($(root, 'result')!.className).toContain(`result-${status}`);

    useAuctionUi.setState({ selectedLotId: null });
    await vi.waitFor(() => expect(root.querySelector(`[data-lot="${lot.id}"] .lot-status`)!.textContent).toBe(t(`bidding.status.${status}`)));
  });

  it('не хватает денег с учётом сборов — кнопка заблокирована с пояснением', async () => {
    setup(lot.startPrice); // ставка есть, а сборов уже не покрыть
    const root = mount();
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'bid')).not.toBeNull());
    expect(($(root, 'bid') as HTMLButtonElement).disabled).toBe(true);
    expect(root.querySelector('.live-note')!.textContent).toBe(t('bidding.blocked.funds'));
  });

  it('панель «Активные торги»: карточка на каждые торги; другой лот можно начать, пока идут первые', async () => {
    const root = mount();
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'bid')).not.toBeNull());
    const other = generateLots(hall, 0, 'live-ui')[1]!;

    useAuctionUi.setState({ selectedLotId: null });
    await vi.waitFor(() => expect($(root, `active-${lot.id}`)).not.toBeNull());
    expect($(root, 'active')!.textContent).toContain(t('active.title', { count: 1 }));

    useAuctionUi.setState({ selectedLotId: other.id });
    await vi.waitFor(() => expect($(root, 'enter')).not.toBeNull());
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'bid')).not.toBeNull());
    useAuctionUi.setState({ selectedLotId: null });
    await vi.waitFor(() => expect(root.querySelectorAll('.active-card')).toHaveLength(2));
  });
});
