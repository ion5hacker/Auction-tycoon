// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState, type GameState } from '../../core/state';
import { balance, bankById, staffRoleById } from '../../data';
import { generateLots } from '../../core/lots/generate';
import { auctions } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'finance' } }));

const T0 = 5_000_000;
const small = bankById.get('small_bank')!;
const DAY = balance.dayLengthMinutes * 60_000;
function setup(over: Partial<GameState> = {}, tab: 'office' | 'auction' = 'office') {
  time.now = () => T0;
  useGame.setState({ game: { ...{ ...createInitialState('fin-ui', T0), rank: 3 }, ...over }, tab, saveEnabled: true });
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

describe('финансы на вкладке «Офис»', () => {
  beforeEach(() => setup());

  it('без долгов и сделок: нули, прогноз «хватает», долгов нет', () => {
    const root = mount();
    expect($(root, 'debt')!.textContent).toBe(t('finance.nodebt'));
    expect($(root, 'week-net')!.textContent).toBe(formatYen(0));
    expect($(root, 'forecast')!.textContent).toBe(t('finance.forecast.ok', { total: formatYen(0) }));
  });

  it('взять кредит: деньги пришли, долг и срок показаны, кредитные деньги не в «итого»', async () => {
    const root = mount();
    const before = game().money;
    click($(root, `take-${small.id}`));
    await vi.waitFor(() => expect($(root, 'loan-loan-1')).not.toBeNull());
    expect(game().money).toBe(before + 1_000_000);
    expect($(root, 'debt')!.textContent).toBe(t('finance.debt', { amount: formatYen(1_000_000) }));
    expect($(root, 'bank-small_bank')!.textContent).toContain(formatYen(small.limitBase - 1_000_000));
    useNav.getState().close('office'); // сводка дня — на главном экране «Офиса»
    await vi.waitFor(() => expect($(root, 'summary-loans')!.textContent).toBe(formatYen(1_000_000)));
    expect($(root, 'summary-net')!.textContent).toBe(formatYen(0));
  });

  it('вернуть частями и целиком', async () => {
    const root = mount();
    click($(root, `take-${small.id}`));
    await vi.waitFor(() => expect($(root, 'repay-part-loan-1')).not.toBeNull());
    click($(root, 'repay-part-loan-1'));
    await vi.waitFor(() => expect(game().loans.items[0]!.principal).toBe(1_000_000 - balance.loans.step));
    click($(root, 'repay-all-loan-1'));
    await vi.waitFor(() => expect(game().loans.items).toEqual([]));
    expect($(root, 'debt')!.textContent).toBe(t('finance.nodebt'));
  });

  it('банк с условием закрыт с причиной; лимит исчерпан', () => {
    const root = mount();
    expect(($(root, 'take-big_bank') as HTMLButtonElement).disabled).toBe(true);
    expect($(root, 'take-big_bank')!.textContent).toBe(t('loan.blocked.locked'));
    setup({ loans: { items: [{ id: 'loan-1', bankId: small.id, principal: small.limitBase, takenAtMs: 0, dueDay: 99 }], taken: 1, paidThroughDay: 0 } });
    expect($(mount(), `take-${small.id}`)!.textContent).toBe(t('loan.blocked.limit'));
  });

  it('прогноз предупреждает: денег не хватит на завтрашние расходы', () => {
    const salary = staffRoleById.get('bidder')!.salaryPerDay;
    const employee = { id: 'bidder-1', roleId: 'bidder', level: 1, traits: [], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null};
    setup({ money: 1, staff: { hired: [employee], hiredTotal: 1, paidThroughDay: 0, load: { day: -1, lots: 0, overdue: 0 } } });
    const root = mount();
    expect($(root, 'forecast')!.textContent).toBe(t('finance.forecast.short', { amount: formatYen(salary - 1), total: formatYen(salary) }));
    expect($(root, 'forecast')!.getAttribute('data-leader')).toBe('');
  });

  it('просроченный кредит: ставка удвоена в тексте, аккредитация приостановлена, лот не открыть', () => {
    const lateDay = small.termDays + balance.loans.graceDays + 1;
    const loans = { items: [{ id: 'loan-1', bankId: small.id, principal: 1_000_000, takenAtMs: 0, dueDay: small.termDays }], taken: 1, paidThroughDay: lateDay };
    const g = { ...createInitialState('fin-ui', T0), rank: 3 };
    // день 1-й торгов совпадает с понедельником: ставим клок на понедельник той же недели (день кратен 7)
    const monday = Math.ceil(lateDay / 7) * 7;
    useGame.setState({ game: { ...g, loans: { ...loans, paidThroughDay: monday }, clock: { ...g.clock, gameMs: monday * DAY + 1000 } }, tab: 'office' });
    const root = mount();
    expect($(root, 'suspended-note')!.textContent).toBe(t('finance.suspended'));
    expect($(root, 'loan-loan-1')!.textContent).toContain(t('loan.overdue', { days: monday - small.termDays }));
    useGame.setState({ tab: 'auction' });
    useAuctionUi.setState({ selectedLotId: generateLots(auctions[0]!, monday, 'fin-ui')[0]!.id });
    return vi.waitFor(() => expect($(root, 'suspended')!.textContent).toBe(t('finance.suspended')));
  });
});
