// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { carriers } from '../../data';
import { MAP_H, MAP_W } from '../../scene/mapLayout';
import { baseLot, mkLot, QUIET } from '../../core/testing/bidKit';
import { t } from '../../i18n';

const T0 = 5_000_000;
const MIN = 60_000;
const painted: string[] = [];
const ctx = { fillStyle: '', fillRect: (...a: number[]) => void painted.push(a.join(',')), clearRect: () => void painted.splice(0, painted.length) };

beforeEach(() => {
  painted.length = 0;
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never; // в jsdom нет реального canvas
  time.now = () => T0;
  useGame.setState({ game: createInitialState('map-ui', T0), tab: 'shipping', saveEnabled: true });
});
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

describe('карта на вкладке «Порт»', () => {
  it('есть даже без судов: холст логического размера, рисуется, подпись цветов перевозчиков', async () => {
    const root = mount();
    const canvas = $(root, 'map') as HTMLCanvasElement;
    expect([canvas.width, canvas.height]).toEqual([MAP_W, MAP_H]);
    expect(canvas.getAttribute('aria-label')).toBe(t('map.label'));
    await vi.waitFor(() => expect(painted.length).toBeGreaterThan(50));
    for (const c of carriers.filter((x) => !x.own)) expect($(root, `legend-${c.id}`)!.textContent).toBe(t(c.nameKey));
    for (const c of carriers.filter((x) => x.own)) expect($(root, `legend-${c.id}`), 'свои суда в легенде только после покупки').toBeNull();
    expect($(root, 'port-empty')).not.toBeNull();
  });

  it('судно в пути добавляет спрайт на карту и убирает его после прибытия', async () => {
    const root = mount();
    const base = Number(($(root, 'map') as HTMLElement).dataset.items);
    const lot = mkLot(QUIET);
    const car = { id: baseLot.id, lot, price: 1, cost: 2, boughtAtMs: 0, damage: 0, seized: null, status: 'shipping' as const,
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 10 * MIN, fee: 1, insured: false } };
    const g = useGame.getState().game;
    useGame.setState({ game: { ...g, garage: [car], clock: { ...g.clock, gameMs: 5 * MIN } } });
    await vi.waitFor(() => expect(Number(($(root, 'map') as HTMLElement).dataset.items)).toBe(base + 2)); // волны и судно
    useGame.setState({ game: { ...useGame.getState().game, garage: [{ ...car, status: 'arrived' }] } });
    await vi.waitFor(() => expect(Number(($(root, 'map') as HTMLElement).dataset.items)).toBe(base));
  });
});
