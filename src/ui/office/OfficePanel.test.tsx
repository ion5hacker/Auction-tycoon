// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { balance, furnitureById, offices } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'office' } }));

const T0 = 5_000_000;
function setup(over: Partial<GameState> = {}) {
  time.now = () => T0;
  useGame.setState({ game: { ...createInitialState('office-ui', T0), money: 50_000_000, ...over }, tab: 'office', saveEnabled: true });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();
const game = () => useGame.getState().game;
const [desk, room] = offices;
const phone = furnitureById.get('phone_line')!;

describe('панель «Офис»', () => {
  beforeEach(() => setup());

  it('показывает уровень, аренду, слоты и цену переезда', () => {
    const root = mount();
    expect($(root, 'office-level')!.textContent).toBe(t('office.level', { level: 1, name: t(desk!.nameKey) }));
    expect($(root, 'office-rent')!.textContent).toBe(t('office.rent.free'));
    expect($(root, 'office-slots')!.textContent).toBe(t('office.slots', { used: 0, total: desk!.furnitureSlots }));
    expect($(root, 'office-upgrade')!.textContent).toBe(t('office.upgrade', { cost: formatYen(room!.upgradeCost) }));
  });

  it('переезд: уровень растёт, деньги списаны, аренда и места обновились', async () => {
    const root = mount();
    click($(root, 'office-upgrade'));
    await vi.waitFor(() => expect($(root, 'office-level')!.textContent).toBe(t('office.level', { level: 2, name: t(room!.nameKey) })));
    expect(game().money).toBe(50_000_000 - room!.upgradeCost);
    expect($(root, 'office-rent')!.textContent).toBe(t('office.rent', { amount: formatYen(room!.rentPerDay) }));
    useNav.getState().open('office', 'staff'); // места — в разделе «Штат»
    await vi.waitFor(() => expect($(root, 'staff-seats')!.textContent).toBe(t('staff.seats', { used: 0, total: room!.seats })));
  });

  it('нет денег — кнопка выключена с причиной', () => {
    setup({ money: 1 });
    const btn = $(mount(), 'office-upgrade') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe(t('office.blocked.funds'));
  });

  it('мебель: купить → в списке своих, слот занят, остальное недоступно; продать — вернуть долю', async () => {
    const root = mount();
    click($(root, `buy-${phone.id}`));
    await vi.waitFor(() => expect($(root, `owned-${phone.id}`)).not.toBeNull());
    expect($(root, 'office-slots')!.textContent).toBe(t('office.slots', { used: 1, total: desk!.furnitureSlots }));
    expect($(root, 'buy-coffee_machine')!.textContent).toBe(t('office.blocked.slots'));
    expect($(root, 'buy-second_monitor')!.textContent).toBe(t('office.blocked.locked'));
    click($(root, `sell-${phone.id}`));
    await vi.waitFor(() => expect($(root, `owned-${phone.id}`)).toBeNull());
    expect(game().money).toBe(50_000_000 - phone.cost + Math.round(phone.cost * balance.office.refundShare));
  });

  it('верхний уровень закрыт рангом: кнопка выключена', () => {
    setup({ office: { level: 3, furniture: [], paidThroughDay: -1 } });
    const btn = $(mount(), 'office-upgrade') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe(t('office.blocked.locked'));
  });

  it('сводка дня показывает строку «Офис» с расходом на переезд', async () => {
    const root = mount();
    click($(root, 'office-upgrade'));
    await vi.waitFor(() => expect(game().office.level).toBe(2));
    useNav.getState().close('office'); // сводка дня — на главном экране «Офиса»
    await vi.waitFor(() => expect($(root, 'summary-office')!.textContent).toBe(formatYen(-room!.upgradeCost)));
  });
});
