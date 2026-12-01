// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { BoardPanel } from './BoardPanel';
import { DealersScreen } from './DealersScreen';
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

  it('приплывшая машина под сегодняшнее объявление дилера её страны — пометка «+10%»; другая — без пометки', () => {
    const g0 = createInitialState('board-ui', 0);
    const w = dealerBoard(g0)[0]!;
    const car = (id: string, year: number) => ({
      id, lot: mkLot({ id, modelId: w.modelId, grade: '5', year }), price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived' as const,
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false },
    });
    time.now = () => 0;
    useGame.setState({ game: { ...g0, garage: [car('fit', w.minYear), car('old', w.minYear - 1)] }, tab: 'dealers', saveEnabled: false, report: null });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<DealersScreen />, root);
    expect($(root, 'fits-notice-fit')!.textContent).toContain('10');
    expect($(root, 'fits-notice-old')).toBeNull();
  });
});

describe('справочник цен и аналитик', () => {
  const lot = mkLot({ id: 'a1' });
  const show = (over: Partial<ReturnType<typeof createInitialState>>) => {
    time.now = () => 0;
    useGame.setState({ game: { ...createInitialState('analyst-ui', 0), ...over }, tab: 'auction', saveEnabled: false, report: null });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<PriceRefPanel lot={lot} />, root);
    return root;
  };

  it('ранг 1: ни окупаемости, ни подсказки (нанять ещё нельзя); ранг 2 без аналитика — подсказка; с аналитиком — окупаемость', () => {
    const r1 = show({});
    expect($(r1, 'price-ref-analyst-hint')).toBeNull();
    expect($(r1, 'price-ref-breakeven-russia')).toBeNull();
    expect($(show({ rank: 2 }), 'price-ref-analyst-hint')).not.toBeNull();
    const s0 = createInitialState('analyst-ui', 0);
    const hired = show({ rank: 2, staff: { ...s0.staff, hired: [{ id: 'a', roleId: 'analyst', traits: [], level: 1 } as never] } });
    expect($(hired, 'price-ref-analyst-hint')).toBeNull();
    expect($(hired, 'price-ref-breakeven-russia')).not.toBeNull();
  });
});
