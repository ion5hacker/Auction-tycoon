// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState } from '../../core/state';
import { generateLots, isAuctionDay } from '../../core/lots/generate';
import { auctionById, balance } from '../../data';
import { t } from '../../i18n';

const hall = auctionById.get('tender_osaka')!;
const DAY = balance.dayLengthMinutes * 60_000;
const day = [...Array(14).keys()].find((d) => isAuctionDay(hall, d))!;
const lot = generateLots(hall, day, 'tender-ui')[0]!;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

function mount(joined = true, money = 50_000_000) {
  time.now = () => day * DAY + 1000;
  const g = { ...createInitialState('tender-ui', 0), money, rank: 4, halls: { joined: joined ? ['tokyo_central', hall.id] : ['tokyo_central'] } };
  useGame.setState({ game: { ...g, clock: { gameMs: day * DAY + 1000, lastRealMs: day * DAY + 1000, rewindDebtMs: 0 } }, tab: 'auction', saveEnabled: false });
  useAuctionUi.setState({ hallId: hall.id, selectedLotId: lot.id });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('тендерный лот в листе', () => {
  it('вместо кнопки живых торгов — закрытая заявка; подача, замена и отзыв', async () => {
    const root = mount();
    expect($(root, 'enter')).toBeNull();
    expect($(root, 'tender')).not.toBeNull();
    $(root, 'tender-place')!.click();
    await vi.waitFor(() => expect($(root, 'tender-mine')).not.toBeNull());
    const g = useGame.getState().game;
    expect(g.tenders.bids).toHaveLength(1);
    expect($(root, 'tender-place')!.textContent).toContain(t('tender.replace', { amount: '' }).split(' ')[0]);
    $(root, 'tender-cancel')!.click();
    await vi.waitFor(() => expect($(root, 'tender-mine')).toBeNull());
    expect(useGame.getState().game.tenders.bids).toEqual([]);
  });
  it('без денег кнопка выключена и объяснено почему', () => {
    const root = mount(true, 1000);
    expect(($(root, 'tender-place') as HTMLButtonElement).disabled).toBe(true);
    expect($(root, 'tender-blocked')!.textContent).toBe(t('tender.blocked.funds'));
  });
  it('поручения биддеру в тендерном зале нет', () => {
    const root = mount();
    expect($(root, 'order')).toBeNull();
    expect($(root, 'order-hire')).toBeNull();
  });
});
