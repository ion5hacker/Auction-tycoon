// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import type { Car } from '../../core/logistics/types';
import { mkLot } from '../../core/testing/bidKit';
import { achievements, cars } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

const mount = (over: Partial<GameState>, tab: 'office' | 'dealers' = 'office') => {
  time.now = () => 0;
  useGame.setState({ game: { ...createInitialState('legacy-ui', 0), ...over }, tab, saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
};
const $ = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[data-testid=${id}]`);

describe('раздел «Наследие»', () => {
  beforeEach(() => useNav.setState({ sections: { office: 'legacy' } }));

  it('новая игра: цели наследия с прогрессом, пустая коллекция и статистика', () => {
    const root = mount({});
    const legacy = achievements.filter((a) => a.legacy);
    expect($(root, 'legacy-state')!.textContent).toBe(t('legacy.progress', { n: 0, total: legacy.length }));
    for (const a of legacy) expect($(root, `ach-${a.id}`), a.id).not.toBeNull();
    expect($(root, 'collection-empty')).not.toBeNull();
    expect($(root, 'records-best')!.textContent).toContain(t('records.none'));
    expect($(root, 'records-worst')!.textContent).toContain(t('records.noMistake'));
  });

  it('коллекция, рекорды и выполненные достижения', () => {
    const model = cars[0]!;
    const root = mount({
      collection: { cars: [{ carId: 'k1', modelId: model.id, year: 2019, grade: '4.5', cost: 1_500_000, keptAtMs: 0 }] },
      achievements: {
        done: ['first_deal'],
        legacyDone: false,
        best: { carId: 'b', modelId: model.id, countryId: 'russia', profit: 700_000 },
        worst: null,
        models: [model.id],
        countries: ['russia'],
      },
    });
    expect($(root, 'kept-k1')!.textContent).toBe(t('collection.car', { car: t(model.nameKey), year: 2019, grade: '4.5', cost: formatYen(1_500_000) }));
    expect($(root, 'collection-bonus')).not.toBeNull();
    expect($(root, 'records-best')!.textContent).toContain(formatYen(700_000));
    expect($(root, 'ach-first_deal')!.dataset.done).toBe('true');
    expect($(root, 'ach-deals_50')!.dataset.done).toBe('false');
  });
});

describe('«Оставить себе» у прибывшей машины', () => {
  const arrived: Car = {
    id: 'arr', lot: mkLot({ id: 'arr', modelId: cars[0]!.id }), price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
    shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false },
  };

  it('спрашивает ещё раз; «нет» — ничего; «да» — машина в коллекции', () => {
    const root = mount({ garage: [arrived] }, 'dealers');
    act(() => $(root, 'keep-arr')!.click());
    expect($(root, 'keep-ask-arr')).not.toBeNull();
    act(() => $(root, 'keep-no-arr')!.click());
    expect(useGame.getState().game.garage).toHaveLength(1);
    act(() => $(root, 'keep-arr')!.click());
    act(() => $(root, 'keep-yes-arr')!.click());
    expect(useGame.getState().game.garage).toHaveLength(0);
    expect(useGame.getState().game.collection.cars.map((c) => c.carId)).toEqual(['arr']);
  });
});
