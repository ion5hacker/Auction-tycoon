// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { runwayAfterHire, runwayAfterUpgrade, runwayDays, upkeepPerDay } from '../../core/finance/upkeep';
import { balance } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

const T0 = 5_000_000;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

function mount(section: string, money: number, roles: string[] = ['logistician']) {
  useNav.setState({ sections: { office: section } });
  time.now = () => T0;
  const s0: GameState = { ...createInitialState('upkeep-ui', T0), rank: 3, money: 50_000_000, office: { level: 2, furniture: [], paidThroughDay: 100_000 } };
  useGame.setState({ game: s0, tab: 'office', saveEnabled: false, report: null });
  for (const roleId of roles) useGame.getState().hireStaff(roleId);
  useGame.setState({ game: { ...useGame.getState().game, money } });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('прогноз расходов в «Штате», «Финансах» и «Офисе»', () => {
  beforeEach(() => useNav.setState({ sections: {} }));

  it('«Финансы»: расходы в день по статьям и на сколько дней хватит денег — числа ядра', () => {
    const root = mount('finance', 5_000_000);
    const g = useGame.getState().game;
    const u = upkeepPerDay(g);
    expect($(root, 'upkeep-row')!.textContent).toBe(t('upkeep.row', { salaries: formatYen(u.salaries), rent: formatYen(u.rent), property: formatYen(u.property), interest: formatYen(u.interest), storage: formatYen(u.storage) }));
    expect($(root, 'upkeep-total')!.textContent).toBe(t('upkeep.total', { total: formatYen(u.total) }));
    expect($(root, 'upkeep-runway')!.textContent).toBe(t('upkeep.runway', { count: runwayDays(g)! }));
    expect($(root, 'upkeep-runway')!.dataset.signal).toBeUndefined();
  });

  it('«Штат»: запас на виду; найм, после которого денег меньше чем на 10 дней, — предупреждение у кнопки', () => {
    // Денег впритык: найм логиста ещё возможен, но запас после него — пара дней.
    const root = mount('staff', 400_000);
    const g = useGame.getState().game;
    expect($(root, 'upkeep-runway')).not.toBeNull();
    const after = runwayAfterHire(g, 'sales_agent')!;
    expect(after).toBeLessThan(balance.finance.runwayWarnDays);
    expect($(root, 'runway-sales_agent')!.textContent).toBe(t('upkeep.after', { count: after }));
    // С запасом — предупреждения нет.
    const rich = mount('staff', 50_000_000);
    expect($(rich, 'runway-sales_agent')).toBeNull();
  });

  it('«Офис»: переезд, после которого денег меньше чем на 10 дней, — предупреждение', () => {
    const root = mount('office', 9_000_000);
    const after = runwayAfterUpgrade(useGame.getState().game)!;
    expect(after).toBeLessThan(balance.finance.runwayWarnDays);
    expect($(root, 'runway-upgrade')!.textContent).toBe(t('upkeep.after', { count: after }));
  });
});
