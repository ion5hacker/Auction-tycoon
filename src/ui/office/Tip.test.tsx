// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { tipOfDay } from '../../core/tips/today';
import { t } from '../../i18n';

function mount(over: Partial<GameState> = {}) {
  time.now = () => 0;
  useGame.setState({ game: { ...createInitialState('tip-ui', 0), ...over }, tab: 'office', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const tip = (root: Element) => root.querySelector('[data-testid="tip"]') as HTMLElement | null;

describe('совет дня на «Офисе»', () => {
  it('после обучения: портрет Гэна и сегодняшний совет', () => {
    const root = mount({ tutorial: { skipped: true, reached: 0 } });
    const today = tipOfDay(useGame.getState().game)!;
    expect(tip(root)!.dataset.tip).toBe(today.id);
    expect(tip(root)!.textContent).toContain(t(today.textKey));
    expect(tip(root)!.querySelector('[data-testid="char-gen"]')).not.toBeNull();
  });
  it('пока идёт обучение, Гэн говорит там — совета нет', () => {
    expect(tip(mount())).toBeNull();
  });
});
