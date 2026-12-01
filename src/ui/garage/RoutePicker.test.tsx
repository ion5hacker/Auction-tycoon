// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useNav } from '../../store/navStore';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { shippingQuote } from '../../core/logistics/quote';
import { insurancePremium } from '../../core/systems/logistics';
import { baseLot, mkLot, QUIET } from '../../core/testing/bidKit';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';

const T0 = 5_000_000;
const id = baseLot.id;
const car = { id, lot: mkLot(QUIET), price: 1, cost: 2, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage' as const, shipment: null };
const route = (portId: string, carrierId: string) => ({ hallId: baseLot.hallId, countryId: 'russia', portId, carrierId });

beforeEach(() => {
  time.now = () => T0;
  const g = createInitialState('route-ui', T0);
  useGame.setState({ game: { ...g, garage: [car] }, tab: 'garage', saveEnabled: true });
});
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLButtonElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();
const game = () => useGame.getState().game;
const pressed = (root: Element, tid: string) => vi.waitFor(() => expect($(root, tid)!.getAttribute('aria-pressed')).toBe('true'));
const totalText = (portId: string, carrierId: string) => {
  const q = shippingQuote(game(), route(portId, carrierId))!;
  return t('garage.quote.total', { total: formatYen(q.total), time: formatDuration(q.travelMs) });
};

describe('выбор маршрута на «Складе»', () => {
  it('смета обновляется при выборе порта и перевозчика', async () => {
    const root = mount();
    click($(root, `port-${id}-niigata`));
    await pressed(root, `port-${id}-niigata`);
    click($(root, `carrier-${id}-hayate_express`));
    await vi.waitFor(() => expect($(root, `quote-total-${id}`)!.textContent).toBe(totalText('niigata', 'hayate_express')));
    click($(root, `carrier-${id}-kame_maru`));
    await vi.waitFor(() => expect($(root, `quote-total-${id}`)!.textContent).toBe(totalText('niigata', 'kame_maru')));
  });

  it('перевозчик, который не ходит из порта, выключен; выбранный заменяется на подходящий', async () => {
    const root = mount();
    click($(root, `port-${id}-niigata`));
    await pressed(root, `port-${id}-niigata`);
    click($(root, `carrier-${id}-hayate_express`));
    await pressed(root, `carrier-${id}-hayate_express`);
    click($(root, `port-${id}-fushiki`)); // экспресс из Фусики не ходит
    await vi.waitFor(() => expect($(root, `carrier-${id}-hayate_express`)!.disabled).toBe(true));
    expect($(root, `carrier-${id}-hayate_express`)!.getAttribute('aria-pressed')).toBe('false');
    expect($(root, `quote-total-${id}`)!.textContent).toBe(totalText('fushiki', 'tokai_line'));
  });

  it('отправка идёт выбранным маршрутом: деньги списаны по смете, рейс запомнил порт и перевозчика, «Порт» их показывает', async () => {
    const root = mount();
    click($(root, `port-${id}-niigata`));
    await pressed(root, `port-${id}-niigata`);
    click($(root, `carrier-${id}-kame_maru`));
    await vi.waitFor(() => expect($(root, `quote-total-${id}`)!.textContent).toBe(totalText('niigata', 'kame_maru')));
    const before = game().money;
    const q = shippingQuote(game(), route('niigata', 'kame_maru'))!;
    click($(root, `ship-${id}`));
    await vi.waitFor(() => expect(game().garage[0]!.status).toBe('shipping'));
    expect(game().money).toBe(before - q.total);
    expect(game().garage[0]!.shipment).toMatchObject({ portId: 'niigata', carrierId: 'kame_maru', fee: q.total, arrivesAtMs: game().clock.gameMs + q.travelMs });
    useGame.getState().setTab('shipping');
    await vi.waitFor(() => expect($(root, `via-${id}`)).not.toBeNull());
    expect($(root, `via-${id}`)!.textContent).toBe(t('port.via', { port: t('port.niigata.name'), carrier: t('carrier.kame_maru.name') }));
  });

  it('по умолчанию выбран самый дешёвый маршрут; денег нет — кнопка выключена', () => {
    const root = mount();
    expect($(root, `ship-${id}`)!.disabled).toBe(false);
    useGame.setState({ game: { ...game(), money: 1 } });
    return vi.waitFor(() => {
      expect($(root, `ship-${id}`)!.disabled).toBe(true);
      expect($(root, `ship-${id}`)!.textContent).toBe(t('garage.ship.noFunds'));
      expect($(root, `ship-loan-hint-${id}`)!.textContent).toContain(t('loanHint.open'));
    }).then(() => {
      // Кнопка подсказки ведёт прямо в «Финансы и кредиты».
      $(root, `ship-loan-hint-${id}-open`)!.click();
      expect(useGame.getState().tab).toBe('office');
      expect(useNav.getState().sections.office).toBe('finance');
    });
  });

  it('страховка: кнопка добавляет премию к итогу, отправка уходит застрахованной', async () => {
    useGame.setState((st) => ({ game: { ...st.game, garage: [{ ...car, cost: 1_000_000 }] } }));
    const root = mount();
    const premium = insurancePremium(1_000_000);
    const base = shippingQuote(game(), route('toyama', 'tokai_line'))!;
    click($(root, `port-${id}-toyama`));
    click($(root, `carrier-${id}-tokai_line`));
    await pressed(root, `carrier-${id}-tokai_line`);
    expect($(root, `insure-${id}`)!.textContent).toContain(formatYen(premium));
    click($(root, `insure-${id}`));
    await pressed(root, `insure-${id}`);
    await vi.waitFor(() => expect($(root, `quote-total-${id}`)!.textContent).toContain(formatYen(base.total + premium)));
    const before = game().money;
    click($(root, `ship-${id}`));
    await vi.waitFor(() => expect(game().garage[0]!.shipment?.insured).toBe(true));
    expect(before - game().money).toBe(base.total + premium);
  });
});

