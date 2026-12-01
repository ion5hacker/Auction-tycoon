// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { balance, carById, rivalById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'rivals' } }));

const mount = (over: Partial<GameState>) => {
  time.now = () => 0;
  useGame.setState({ game: { ...createInitialState('riv-ui', 0), ...over }, tab: 'office', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
};
const $ = (root: HTMLElement, id: string) => root.querySelector(`[data-testid=${id}]`);

describe('соперники на «Офисе»', () => {
  it('пока соперники закрыты рангом — заглушка', () => {
    const root = mount({ rank: 1 });
    expect($(root, 'rivals')).toBeNull();
    expect($(root, 'rivals-empty')).not.toBeNull();
  });

  it('рейтинг: места по выигрышам, счёт с игроком, кошелёк; охота — модели игрока', () => {
    const model = [...carById.values()][0]!;
    const start = rivalById.get('tanaka_trade')!.budget.start;
    const root = mount({
      rank: 2,
      rivals: {
        stats: { mori_motors: { wins: 5, spent: 3_000_000, taken: 2, beaten: 1, budget: 0 } },
        day: 0,
        recent: Array<string>(balance.rivals.hunt.minWins).fill(model.id),
      },
    });
    const cards = [...root.querySelectorAll('[data-testid=rivals] > div')].map((d) => d.getAttribute('data-testid'));
    expect(cards).toEqual(['rival-mori_motors', 'rival-tanaka_trade', 'rival-kobayashi_auto']);
    expect($(root, 'rival-score-mori_motors')!.textContent).toBe(t('rivals.score', { wins: 5, spent: formatYen(3_000_000) }));
    expect($(root, 'rival-duel-mori_motors')!.textContent).toBe(t('rivals.duel', { taken: 2, beaten: 1 }));
    expect($(root, 'rival-budget-mori_motors')!.textContent).toBe(t('rivals.broke'));
    expect($(root, 'rival-budget-tanaka_trade')!.textContent).toBe(t('rivals.budget', { budget: formatYen(start) }));
    expect($(root, 'rivals-hunt')!.textContent).toBe(t('rivals.hunt', { models: t(model.nameKey) }));
  });
});
