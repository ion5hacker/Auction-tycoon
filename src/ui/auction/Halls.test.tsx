// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState } from '../../core/state';
import { auctionById, auctions } from '../../data';

const hok = auctionById.get('hokkaido_regional')!;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

function mount(rank: number, money: number) {
  time.now = () => 0;
  useAuctionUi.setState({ hallId: 'tokyo_central', selectedLotId: null });
  useGame.setState({ game: { ...createInitialState('halls-ui', 0), rank, money }, tab: 'auction', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('выбор зала', () => {
  it('закрытый зал: условия и кнопка выключена; при ранге и деньгах — вступление открывает зал', async () => {
    const root = mount(1, 50_000_000);
    expect($(root, `hall-tab-${hok.id}`)).toBeNull(); // closed by rank: behind "More halls"
    $(root, 'hall-more')!.click();
    await vi.waitFor(() => expect($(root, `hall-tab-${hok.id}`)).not.toBeNull());
    $(root, `hall-tab-${hok.id}`)!.click();
    await vi.waitFor(() => expect($(root, 'join-hall')).not.toBeNull());
    expect($(root, 'join-need')).not.toBeNull();
    expect(($(root, 'join-btn') as HTMLButtonElement).disabled).toBe(true);

    const ok = mount(hok.requires.rank!, 50_000_000);
    $(ok, `hall-tab-${hok.id}`)!.click();
    await vi.waitFor(() => expect($(ok, 'join-btn')).not.toBeNull());
    expect(($(ok, 'join-btn') as HTMLButtonElement).disabled).toBe(false);
    $(ok, 'join-btn')!.click();
    expect(useGame.getState().game.halls.joined).toContain(hok.id);
    expect(useGame.getState().game.money).toBe(50_000_000 - hok.membershipFee);
    await vi.waitFor(() => expect($(ok, 'join-hall')).toBeNull());
  });

  it('на виду — свои залы и те, куда можно вступить; закрытые по рангу — под «Ещё залы (N)»', async () => {
    const root = mount(2, 0);
    const tabs = () => [...root.querySelectorAll('[data-testid^="hall-tab-"]')].map((b) => b.getAttribute('data-testid')!.slice(9));
    const open = auctions.filter((h) => (h.requires.rank ?? 1) <= 2).map((h) => h.id);
    expect(tabs()).toEqual(open);
    expect($(root, 'hall-more')!.textContent).toContain(String(auctions.length - open.length));
    $(root, 'hall-more')!.click();
    await vi.waitFor(() => expect(tabs()).toEqual(auctions.map((h) => h.id)));
  });
});
