// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { BoardPanel } from './BoardPanel';
import { PriceRefPanel } from '../auction/PriceRefPanel';
import { Filters } from '../auction/Filters';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState } from '../../core/state';
import { dealerBoard } from '../../core/sales/board';
import { NO_FILTER } from '../../core/lots/filter';
import { mkLot } from '../../core/testing/bidKit';
import { carById } from '../../data';
import { t } from '../../i18n';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
function mount(node: preact.JSX.Element) {
  time.now = () => 0;
  useGame.setState({ game: createInitialState('board-ui', 0), tab: 'dealers', saveEnabled: false, report: null });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(node, root);
  return root;
}

describe('доска объявлений в интерфейсе', () => {
  it('объявление дилера: модель, оценка, год, цена; «Искать на аукционе» ставит фильтр и открывает аукцион', async () => {
    const root = mount(<BoardPanel />);
    const w = dealerBoard(useGame.getState().game)[0]!;
    const card = $(root, `want-${w.dealerId}`)!;
    expect(card.textContent).toContain(t(carById.get(w.modelId)!.nameKey));
    expect(card.textContent).toContain(String(w.minYear));
    useAuctionUi.setState({ filter: NO_FILTER, selectedLotId: 'x' });
    $(root, `want-search-${w.dealerId}`)!.click();
    await vi.waitFor(() => expect(useGame.getState().tab).toBe('auction'));
    expect(useAuctionUi.getState().filter).toEqual({ makerId: carById.get(w.modelId)!.makerId, minGrade: w.minGrade, minYear: w.minYear, maxPrice: null });
    expect(useAuctionUi.getState().selectedLotId).toBeNull();
  });

  it('в листе подходящего лота — «подходит под объявление», у неподходящего — нет', () => {
    const w = dealerBoard(createInitialState('board-ui', 0))[0]!;
    const fits = mkLot({ modelId: w.modelId, grade: '5', year: w.minYear + 1 });
    expect($(mount(<PriceRefPanel lot={fits} />), `price-ref-want-${w.dealerId}`)).not.toBeNull();
    const old = mkLot({ modelId: w.modelId, grade: '5', year: w.minYear - 1 });
    expect($(mount(<PriceRefPanel lot={old} />), `price-ref-want-${w.dealerId}`)).toBeNull();
  });

  it('год из объявления виден в фильтре, даже если его нет среди стандартных вариантов', () => {
    useAuctionUi.setState({ filter: { ...NO_FILTER, minYear: 2021 } });
    const root = mount(<Filters />);
    const years = [...root.querySelectorAll('select')].find((sel) => [...sel.options].some((o) => o.value === '2021'));
    expect(years?.value).toBe('2021');
  });
});
