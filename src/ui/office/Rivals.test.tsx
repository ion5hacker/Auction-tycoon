// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useNav } from '../../store/navStore';

// Панели живут в разделах меню вкладки: открываем нужный раздел.
beforeEach(() => useNav.setState({ sections: { office: 'rivals' } }));

describe('соперники на «Офисе»', () => {
  it('пока никто не выигрывал — панели нет; потом — имя и счёт', () => {
    time.now = () => 0;
    const mount = (rivals: Record<string, { wins: number; spent: number }>) => {
      useGame.setState({ game: { ...createInitialState('riv-ui', 0), rivals }, tab: 'office', saveEnabled: false });
      const root = document.createElement('div');
      document.body.replaceChildren(root);
      render(<App />, root);
      return root;
    };
    expect(mount({}).querySelector('[data-testid=rivals]')).toBeNull();
    const root = mount({ mori_motors: { wins: 2, spent: 3_000_000 } });
    expect(root.querySelector('[data-testid=rival-score-mori_motors]')!.textContent).toBe(t('rivals.score', { wins: 2, spent: formatYen(3_000_000) }));
    expect(root.querySelector('[data-testid=rival-tanaka_trade]')).toBeNull();
  });
});
