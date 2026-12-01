// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { applyAction } from '../../core/game';
import { baseRateOf } from '../../core/fx/rates';
import type { Car } from '../../core/logistics/types';
import { currencies } from '../../data';
import { baseLot, mkLot, QUIET } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatPercent, formatRate } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { dealers: 'fx' } }));

const T0 = 5_000_000;
function setup(over: Partial<GameState>, tab: 'dealers' | 'garage') {
  time.now = () => T0;
  useGame.setState({ game: { ...{ ...createInitialState('fx-ui', T0), rank: 3 }, money: 50_000_000, ...over }, tab, saveEnabled: true });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();
const withLawyer = (): GameState => applyAction({ ...{ ...createInitialState('fx-ui', T0), rank: 3 }, money: 50_000_000 }, { type: 'staff.hire', roleId: 'lawyer' }).state;
const stock: Car = { id: baseLot.id, lot: mkLot(QUIET), price: 1, cost: 2, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null };

describe('курсы на экране «Дилеры»', () => {
  beforeEach(() => vi.useRealTimers());

  it('панель курсов: все иностранные валюты, на старте — «на базовом уровне»', () => {
    setup({}, 'dealers');
    const root = mount();
    for (const c of currencies.filter((x) => x.id !== 'JPY')) {
      expect($(root, `fx-${c.id}`)!.textContent).toContain(t('fx.row', { code: c.id, rate: formatRate(c.baseRate) }));
      expect($(root, `fx-${c.id}`)!.textContent).toContain(t('fx.dev.flat'));
    }
    expect($(root, 'fx-JPY')).toBeNull();
  });

  it('курс выше базового: отклонение и тренд показаны, строка зелёная', () => {
    const g = { ...createInitialState('fx-ui', T0), rank: 3 };
    const up = baseRateOf('RUB') * 1.1;
    setup({ fx: { rates: { ...g.fx.rates, RUB: up }, prev: { ...g.fx.rates, RUB: baseRateOf('RUB') }, paidThroughDay: 0 } }, 'dealers');
    const row = $(mount(), 'fx-RUB')!;
    expect(row.textContent).toContain(t('fx.dev.up', { pct: formatPercent(0.1) }));
    expect(row.textContent).toContain(t('fx.trend.up'));
    expect(row.getAttribute('data-sign')).toBe('pos');
  });

  it('закрытые страны перечислены с причиной; дилер открытой страны виден', () => {
    useNav.setState({ sections: { dealers: 'dealers' } }); // дилеры и закрытые страны — в разделе «Дилеры»
    setup({}, 'dealers');
    const root = mount();
    expect($(root, 'dealer-card')).not.toBeNull();
    expect($(root, 'closed-mongolia')!.textContent).toContain(t('requires.staff', { role: t('staff.lawyer.name') }));
    expect($(root, 'closed-new_zealand')!.textContent).toContain(t('requires.officeLevel', { level: 2 }));
  });

  it('с юристом Монголия и Киргизия открываются (дилеры появились), Новая Зеландия ждёт офис', () => {
    useNav.setState({ sections: { dealers: 'dealers' } }); // дилеры и закрытые страны — в разделе «Дилеры»
    setup(withLawyer(), 'dealers');
    const root = mount();
    expect($(root, 'dealer-dealer_bat')).not.toBeNull();
    expect($(root, 'dealer-dealer_asan')).not.toBeNull();
    expect($(root, 'closed-mongolia')).toBeNull();
    expect($(root, 'closed-new_zealand')).not.toBeNull();
  });
});

describe('выбор страны на «Складе»', () => {
  it('закрытая страна показывает причину и не даёт выбрать маршрут; открытая — маршрут', async () => {
    setup({ garage: [stock] }, 'garage');
    const root = mount();
    const id = stock.id;
    expect($(root, `ship-${id}`)).not.toBeNull(); // по умолчанию — первая открытая страна (Россия)
    click($(root, `country-${id}-mongolia`));
    await vi.waitFor(() => expect($(root, `country-locked-${id}`)).not.toBeNull());
    expect($(root, `country-locked-${id}`)!.textContent).toContain(t('requires.staff', { role: t('staff.lawyer.name') }));
    expect($(root, `ship-${id}`)).toBeNull();
    click($(root, `country-${id}-russia`));
    await vi.waitFor(() => expect($(root, `ship-${id}`)).not.toBeNull());
  });

  it('с юристом можно отправить в Монголию: рейс идёт в её порт и страну', async () => {
    setup({ ...withLawyer(), garage: [stock] }, 'garage');
    const root = mount();
    const id = stock.id;
    click($(root, `country-${id}-mongolia`));
    await vi.waitFor(() => expect($(root, `ship-${id}`)).not.toBeNull());
    expect($(root, `port-${id}-yokohama`)).toBeNull(); // порты Монголии — на Японском море
    click($(root, `ship-${id}`));
    await vi.waitFor(() => expect(useGame.getState().game.garage[0]!.status).toBe('shipping'));
    expect(useGame.getState().game.garage[0]!.shipment!.countryId).toBe('mongolia');
  });
});
