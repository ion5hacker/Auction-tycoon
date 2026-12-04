// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { branchById, balance } from '../../data';
import { t } from '../../i18n';
import { formatPercent, formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { dealers: 'branches' } }));

const b = branchById.get('branch_russia')!;
const lawyer = { id: 'l', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null};
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

function mount(over = {}) {
  time.now = () => 0;
  useGame.setState({ game: { ...createInitialState('br-ui', 0), money: 100_000_000, rank: 5, staff: { hired: [lawyer], hiredTotal: 1, paidThroughDay: 0, load: { day: -1, lots: 0, overdue: 0 } }, ...over }, tab: 'dealers', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('филиалы на экране «Дилеры»', () => {
  it('без ранга и юриста открыть нельзя, написано что нужно', () => {
    const root = mount({ rank: 1, staff: { hired: [], hiredTotal: 0, paidThroughDay: 0, load: { day: -1, lots: 0, overdue: 0 } } });
    expect(($(root, `branch-open-${b.id}`) as HTMLButtonElement).disabled).toBe(true);
    expect($(root, `branch-need-${b.id}`)!.textContent).toContain(t('requires.rank', { rank: 5 }));
  });
  it('что даёт филиал — цифры из его эффектов в данных, без заглушек', () => {
    const root = mount();
    const text = $(root, `branch-desc-${b.id}`)!.textContent!;
    expect(text).toContain(`+${formatPercent(b.effects.find((e) => e.stat === 'salePrice')!.mod)}`);
    expect(text).not.toMatch(/[{}]/);
  });
  it('открытие списывает цену, показывает аренду; закрытие возвращает половину', async () => {
    const root = mount();
    $(root, `branch-open-${b.id}`)!.click();
    await vi.waitFor(() => expect($(root, `branch-close-${b.id}`)).not.toBeNull());
    expect(useGame.getState().game.money).toBe(100_000_000 - b.buyCost);
    expect($(root, 'branch-rent')!.textContent).toBe(t('branch.rent.total', { amount: formatYen(b.rentPerDay) }));
    $(root, `branch-close-${b.id}`)!.click();
    await vi.waitFor(() => expect($(root, `branch-open-${b.id}`)).not.toBeNull());
    expect(useGame.getState().game.money).toBe(100_000_000 - b.buyCost + Math.round(b.buyCost * balance.office.refundShare));
  });
});
