// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { buildReport } from '../../core/offline/report';
import { t } from '../../i18n';
import { useNav } from '../../store/navStore';
import { carById } from '../../data';
import { gameDay } from '../../core/day';

const T0 = 5_000_000;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
const work = { order: 6, pay: 3, ship: 4, sell: 2, repay: 1 };

function mount(section?: string) {
  useNav.setState({ sections: section ? { office: section } : {} });
  time.now = () => T0;
  const s0 = { ...createInitialState('crew-log', T0), rank: 3, money: 10_000_000, office: { level: 3, furniture: [], paidThroughDay: 100_000 } };
  useGame.setState({ game: s0, tab: 'office', saveEnabled: false, report: null });
  useGame.getState().hireStaff('logistician');
  const g = useGame.getState().game;
  const id = g.staff.hired[0]!.id;
  const day = gameDay(g);
  const log = [
    { atMs: g.clock.gameMs - 120_000, employeeId: id, roleId: 'logistician', work: 'ship' as const, modelId: 'tomowa_hybria' },
    { atMs: g.clock.gameMs - 300_000, employeeId: id, roleId: 'logistician', work: 'repay' as const },
  ];
  useGame.setState({ game: { ...g, crew: { day, done: {}, work, log } } });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}

describe('работа штата на виду', () => {
  beforeEach(() => useNav.setState({ sections: {} }));

  it('«Сводка дня»: строка «Команда: купила 3, отправила 4…» — только сделанное', () => {
    const root = mount();
    const line = $(root, 'summary-crew')!.textContent!;
    expect(line).toBe(t('crew.work.title', { list: [t('crew.work.pay', { count: 3 }), t('crew.work.ship', { count: 4 }), t('crew.work.sell', { count: 2 }), t('crew.work.repay', { count: 1 }), t('crew.work.order', { count: 6 })].join(', ') }));
  });

  it('«Штат»: итоги дня и лента последних дел — кто, что, с какой машиной', () => {
    const root = mount('staff');
    expect($(root, 'crew-log-today')).not.toBeNull();
    const row = $(root, 'crew-log-0')!.textContent!;
    expect(row).toContain(t('crew.log.ship'));
    expect(row).toContain(t(carById.get('tomowa_hybria')!.nameKey));
    expect($(root, 'crew-log-1')!.textContent).toContain(t('crew.log.repay'));
  });

  it('отчёт «пока тебя не было»: строка команды из событий `crew.done`', async () => {
    const root = mount();
    const g = useGame.getState().game;
    const ev = (w: 'sell' | 'ship') => ({ type: 'crew.done' as const, employeeId: 'x', roleId: 'sales_agent', work: w });
    const report = buildReport(g, g, [ev('sell'), ev('sell'), ev('ship')], 3_600_000, false);
    expect(report.crew).toEqual({ order: 0, pay: 0, ship: 1, sell: 2, repay: 0 });
    useGame.setState({ report });
    await vi.waitFor(() => expect($(root, 'away.crew')!.textContent).toBe(t('crew.work.title', { list: [t('crew.work.ship', { count: 1 }), t('crew.work.sell', { count: 2 })].join(', ') })));
  });
});
