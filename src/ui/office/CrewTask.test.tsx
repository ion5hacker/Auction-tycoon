// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { workPerDay } from '../../core/crew/run';
import { t } from '../../i18n';
import { useNav } from '../../store/navStore';

beforeEach(() => useNav.setState({ sections: { office: 'staff' } }));

const T0 = 5_000_000;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
const game = () => useGame.getState().game;

function mountWith(...roles: string[]) {
  time.now = () => T0;
  const s0 = { ...createInitialState('crew-ui', T0), rank: 3, money: 10_000_000, office: { level: 3, furniture: [], paidThroughDay: 100_000 } };
  useGame.setState({ game: s0, tab: 'office', saveEnabled: false });
  for (const roleId of roles) useGame.getState().hireStaff(roleId);
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const change = (el: HTMLElement | null, value: string) => {
  const sel = el as HTMLSelectElement;
  sel.value = value;
  sel.dispatchEvent(new Event('change'));
};

describe('задания штата в «Штате»', () => {
  it('закупщик: счётчик дел за день и правило — класс, оценка, предел меняются', async () => {
    const root = mountWith('buyer');
    const e = game().staff.hired[0]!;
    expect($(root, `work-${e.id}`)!.textContent).toBe(t('crew.today', { done: 0, total: workPerDay(e) }));
    $(root, `task-class-${e.id}-sedan`)!.click();
    await vi.waitFor(() => expect(game().staff.hired[0]!.task).toMatchObject({ kind: 'buy', classes: ['sedan'] }));
    change($(root, `task-grade-${e.id}`), '4.5');
    change($(root, `task-price-${e.id}`), '3000000');
    await vi.waitFor(() => expect(game().staff.hired[0]!.task).toMatchObject({ minGrade: '4.5', maxPrice: 3_000_000, classes: ['sedan'] }));
  });

  it('агент: страна и порог; у логиста задания нет, только счётчик', async () => {
    const root = mountWith('sales_agent', 'logistician');
    const [agent, log] = game().staff.hired;
    change($(root, `task-floor-${agent!.id}`), '0.1');
    await vi.waitFor(() => expect(game().staff.hired[0]!.task).toMatchObject({ kind: 'sell', minMargin: 0.1 }));
    expect($(root, `task-${log!.id}`)).toBeNull();
    expect($(root, `work-${log!.id}`)).not.toBeNull();
  });
});
