// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { balance, offices, staffRoleById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'staff' } }));

const T0 = 5_000_000;
function setup(over: Partial<GameState> = {}) {
  time.now = () => T0;
  useGame.setState({ game: { ...{ ...createInitialState('staff-ui', T0), rank: 3 }, ...over }, tab: 'office', saveEnabled: true });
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
const SEATS = offices[0]!.seats;
const bidder = staffRoleById.get('bidder')!;

describe('штат на вкладке «Офис»', () => {
  beforeEach(() => setup());

  it('пока никого: подсказка, места, кнопки найма с ценой', () => {
    const root = mount();
    expect($(root, 'staff-empty')!.textContent).toBe(t('staff.empty'));
    expect($(root, 'staff-seats')!.textContent).toBe(t('staff.seats', { used: 0, total: SEATS }));
    expect($(root, 'hire-bidder')!.textContent).toBe(t('staff.hire', { fee: formatYen(bidder.hireFee) }));
  });

  it('найм: деньги списаны, сотрудник в списке с зарплатой, места заняты', async () => {
    const root = mount();
    click($(root, 'hire-bidder'));
    await vi.waitFor(() => expect($(root, 'emp-bidder-1')).not.toBeNull());
    expect(game().money).toBe(createInitialState('x', 0).money - bidder.hireFee);
    expect($(root, 'emp-bidder-1')!.textContent).toContain(t('staff.salary', { amount: formatYen(bidder.salaryPerDay) }));
    expect($(root, 'staff-seats')!.textContent).toBe(t('staff.seats', { used: 1, total: SEATS }));
    expect($(root, 'staff-payroll')!.textContent).toBe(t('staff.payroll', { amount: formatYen(bidder.salaryPerDay) }));
  });

  it('мест нет — кнопки найма выключены с причиной', async () => {
    const root = mount();
    for (let i = 0; i < SEATS; i++) click($(root, 'hire-translator'));
    await vi.waitFor(() => expect(($(root, 'hire-bidder') as HTMLButtonElement).disabled).toBe(true));
    expect($(root, 'hire-bidder')!.textContent).toBe(t('staff.blocked.seats'));
  });

  it('не хватает денег — кнопка выключена с причиной', () => {
    setup({ money: bidder.hireFee - 1 });
    const btn = $(mount(), 'hire-bidder') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe(t('staff.blocked.funds'));
  });

  it('увольнение убирает сотрудника и освобождает место', async () => {
    const root = mount();
    click($(root, 'hire-bidder'));
    await vi.waitFor(() => expect($(root, 'fire-bidder-1')).not.toBeNull());
    click($(root, 'fire-bidder-1'));
    await vi.waitFor(() => expect($(root, 'emp-bidder-1')).toBeNull());
    expect(game().staff.hired).toEqual([]);
  });

  it('сводка дня показывает строку «Штат» с платой за найм', async () => {
    const root = mount();
    click($(root, 'hire-bidder'));
    await vi.waitFor(() => expect(useGame.getState().game.staff.hired).toHaveLength(1));
    useNav.getState().close('office'); // сводка дня — на главном экране «Офиса»
    await vi.waitFor(() => expect($(root, 'summary-salaries')!.textContent).toBe(formatYen(-bidder.hireFee)));
  });

  it('на ранге 1 найм закрыт, и под кнопкой написано, что нужно', () => {
    setup({ rank: 1 });
    const root = mount();
    expect(($(root, 'hire-bidder') as HTMLButtonElement).disabled).toBe(true);
    expect($(root, 'need-bidder')!.textContent).toBe(t('requires.need', { need: t('requires.rank', { rank: 2 }) }));
  });
});

describe('обучение в интерфейсе', () => {
  beforeEach(() => setup({ money: 10_000_000 }));

  it('«старшего биддера» в найме нет; нанятый биддер: ур. 1, кнопка обучения → «учится» → ур. 2', async () => {
    const root = mount();
    expect($(root, 'role-senior_bidder')).toBeNull();
    click($(root, 'hire-bidder'));
    await vi.waitFor(() => expect(game().staff.hired).toHaveLength(1));
    const e = game().staff.hired[0]!;
    await vi.waitFor(() => expect($(root, `emp-${e.id}`)!.textContent).toContain(t('staff.level', { level: 1 })));
    click($(root, `train-${e.id}`));
    await vi.waitFor(() => expect($(root, `training-${e.id}`)).not.toBeNull());
    time.now = () => T0 + 1e9; // much later: training long done
    useGame.getState().tick(time.now());
    await vi.waitFor(() => expect($(root, `maxlevel-${e.id}`)).not.toBeNull());
    expect($(root, `emp-${e.id}`)!.textContent).toContain(t('staff.level', { level: 2 }));
  });
});

describe('усталость в интерфейсе', () => {
  beforeEach(() => setup({ money: 10_000_000 }));

  it('видна усталость; уставший помечен; отпуск → «в отпуске» → снова бодр', async () => {
    const root = mount();
    click($(root, 'hire-bidder'));
    await vi.waitFor(() => expect(game().staff.hired).toHaveLength(1));
    const e = game().staff.hired[0]!;
    await vi.waitFor(() => expect($(root, `fatigue-${e.id}`)!.textContent).toBe(t('staff.fatigue', { pct: 0 })));
    expect($(root, `rest-${e.id}`)).toBeNull(); // бодрого в отпуск не отправить
    const tired = balance.staff.burnout.tiredAt;
    useGame.setState({ game: { ...game(), staff: { ...game().staff, hired: [{ ...e, fatigue: tired }] } } });
    await vi.waitFor(() => expect($(root, `fatigue-${e.id}`)!.textContent).toBe(t('staff.fatigue.tired', { pct: tired })));
    expect($(root, `fatigue-${e.id}`)!.dataset.signal).toBe('warning');
    click($(root, `rest-${e.id}`));
    await vi.waitFor(() => expect($(root, `resting-${e.id}`)).not.toBeNull());
    time.now = () => T0 + 1e9; // отпуск давно кончился
    useGame.getState().tick(time.now());
    await vi.waitFor(() => expect($(root, `fatigue-${e.id}`)!.textContent).toBe(t('staff.fatigue', { pct: 0 })));
  });
});
