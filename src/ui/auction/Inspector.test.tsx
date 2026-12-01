// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from 'preact';
import { InspectorPanel } from './InspectorPanel';
import { SalePanel } from '../dealers/SalePanel';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { inspectorReport } from '../../core/lots/inspect';
import { mkLot } from '../../core/testing/bidKit';
import { t } from '../../i18n';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
function mount(game: GameState, node: preact.JSX.Element) {
  time.now = () => 0;
  useGame.setState({ game, tab: 'auction', saveEnabled: false, report: null });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(node, root);
  return root;
}
const s0 = createInitialState('insp-ui', 0);
const withInspector: GameState = { ...s0, rank: 3, staff: { ...s0.staff, hired: [{ id: 'i', roleId: 'inspector', traits: ['keen_eye'], level: 1 } as never] } };
const flood = (n: number) => mkLot({ id: `fl${n}`, hidden: { trueGrade: '4', hiddenDefects: [], fraud: 'flood' } });

describe('инспектор в листе лота', () => {
  it('ранг 1 — панели нет; ранг 3 без инспектора — подсказка нанять', () => {
    expect($(mount(s0, <InspectorPanel lot={flood(0)} />), 'inspector')).toBeNull();
    expect($(mount({ ...s0, rank: 3 }, <InspectorPanel lot={flood(0)} />), 'inspector-hint')).not.toBeNull();
  });

  it('с инспектором: подозрение с названием подвоха или «не нашёл»', () => {
    const lot = Array.from({ length: 30 }, (_, n) => flood(n)).find((l) => inspectorReport(withInspector, l)?.kind === 'suspect')!;
    expect($(mount(withInspector, <InspectorPanel lot={lot} />), 'inspector-suspect')!.textContent).toContain(t('fraud.flood'));
    expect($(mount(withInspector, <InspectorPanel lot={mkLot({ id: 'ok' })} />), 'inspector-clean')).not.toBeNull();
  });
});

describe('подвох при продаже', () => {
  it('дилер вскрыл подвох — строка с видом и потерей цены', () => {
    const lot = flood(99);
    const car = { id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived' as const,
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false } };
    const offer = { carId: lot.id, dealerId: 'dealer_vadim', currency: 'RUB', offer: 100_000, ceiling: 120_000, found: true, roundsLeft: 3, expiresAtMs: 1e9, rng: 1 };
    const g = { ...s0, garage: [car], sales: { ...s0.sales, offers: { [lot.id]: offer } } } as GameState;
    expect($(mount(g, <SalePanel car={car} />), `sale-fraud-${lot.id}`)!.textContent).toContain(t('fraud.flood'));
  });
});
