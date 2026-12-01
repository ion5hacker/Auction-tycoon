// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useNav } from '../../store/navStore';
import { createInitialState } from '../../core/state';
import type { Deal } from '../../core/sales/types';
import { balance } from '../../data';
import { t } from '../../i18n';

const shareImage = vi.fn(async () => 'downloaded' as const);
vi.mock('./shareImage', () => ({
  renderCard: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
  shareImage: (...args: unknown[]) => shareImage(...(args as [])),
}));

const T0 = 5_000_000;
const deal = (carId: string, profit: number): Deal => ({
  carId, modelId: 'tomowa_corolo', dealerId: 'dealer_vadim', countryId: 'russia', soldAtMs: 0, salePrice: 1_000_000,
  currency: 'RUB', local: 1, rate: 1, fxEffect: 0, cost: 500_000, freight: 0, profit,
});
function mount(journal: Deal[]) {
  time.now = () => T0;
  useNav.setState({ sections: {} });
  const g = createInitialState('share-ui', T0);
  useGame.setState({ game: { ...g, sales: { ...g.sales, journal } }, tab: 'office', saveEnabled: true });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLButtonElement | null;

describe('кнопка «Поделиться» в журнале сделок', () => {
  beforeEach(() => shareImage.mockClear());

  it('есть у рекорда и крупной сделки, нет у обычной', () => {
    const root = mount([deal('c3', 90_000), deal('c2', balance.share.minProfit + 1), deal('c1', 10_000)]);
    // c2 — и рекорд, и крупная: рекорд главнее
    expect($(root, 'share-c2')!.textContent).toBe(t('share.button.record'));
    expect($(root, 'share-c3')).toBeNull();
    expect($(root, 'share-c1')).toBeNull();
    expect($(root, 'share-c2')!.closest('[data-testid="journal-c2"]')).not.toBeNull();
  });

  it('нажатие — картинка уходит в «поделиться»; без Web Share — сообщение о сохранении', async () => {
    const root = mount([deal('c2', 50_000), deal('c1', 10_000)]);
    $(root, 'share-c2')!.click();
    await vi.waitFor(() => expect(shareImage).toHaveBeenCalledTimes(1));
    expect((shareImage.mock.calls[0] as unknown[])[1]).toBe('auction-tycoon-c2.png');
    await vi.waitFor(() => expect($(root, 'toast')!.textContent).toBe(t('share.downloaded')));
  });
});
