// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { quests } from '../../data';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'quests' } }));

describe('задания на «Офисе»', () => {
  it('нет набора — нет панели; есть — прогресс и награда; выполненное помечено', () => {
    time.now = () => 0;
    const base = createInitialState('quests-ui', 0);
    const mount = (active: { id: string; progress: number; done: boolean }[]) => {
      useGame.setState({ game: { ...base, quests: { day: 0, active } }, tab: 'office', saveEnabled: false });
      const root = document.createElement('div');
      document.body.replaceChildren(root);
      render(<App />, root);
      return root;
    };
    expect(mount([]).querySelector('[data-testid=quests]')).toBeNull();
    const q = quests.find((x) => x.id === 'win_four_lots')!;
    const root = mount([{ id: q.id, progress: 1, done: false }, { id: 'sell_one', progress: 1, done: true }]);
    expect(root.querySelector('[data-testid=quest-state-win_four_lots]')!.textContent).toBe(t('quests.progress', { n: 1, goal: q.goal, money: formatYen(q.reward.money), xp: q.reward.xp }));
    expect(root.querySelector('[data-testid=quest-state-sell_one]')!.textContent).toBe(t('quests.done'));
  });
});
