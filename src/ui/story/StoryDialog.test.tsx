// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { sceneById } from '../../data';
import { t } from '../../i18n';
import { mkLot, QUIET, hall } from '../../core/testing/bidKit';
import { applyAction } from '../../core/game';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
function mount(game = createInitialState('story-ui', 0)) {
  time.now = () => 0;
  useGame.setState({ game, tab: 'office', saveEnabled: false, report: null });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const prologue = sceneById.get('prologue')!;

describe('сюжетный диалог', () => {
  it('новая игра: пролог Гэна, тап — следующая реплика, после последней — сцена обучения', async () => {
    const root = mount();
    expect($(root, 'story')!.dataset.scene).toBe('prologue');
    expect($(root, 'story-line')!.textContent).toBe(t(prologue.lines[0]!.textKey));
    expect($(root, 'char-gen')).not.toBeNull();
    for (let i = 1; i < prologue.lines.length; i++) {
      $(root, 'story-next')!.click();
      await vi.waitFor(() => expect($(root, 'story-line')!.textContent).toBe(t(prologue.lines[i]!.textKey)));
    }
    $(root, 'story-next')!.click();
    await vi.waitFor(() => expect($(root, 'story')!.dataset.scene).toBe('tutorial_first_bid'));
    expect($(root, 'story')!.dataset.line).toBe('0');
    expect(useGame.getState().game.story.seen).toEqual(['prologue']);
  });

  it('«Пропустить сцену» закрывает всю сцену сразу', async () => {
    const root = mount();
    $(root, 'story-skip')!.click();
    await vi.waitFor(() => expect($(root, 'story')!.dataset.scene).toBe('tutorial_first_bid'));
    $(root, 'story-skip')!.click();
    await vi.waitFor(() => expect($(root, 'story')).toBeNull());
    expect(useGame.getState().game.story).toEqual({ seen: ['prologue', 'tutorial_first_bid'], queue: [] });
  });

  it('во время своих торгов диалог ждёт и не перекрывает лот', () => {
    const g = applyAction(createInitialState('story-ui', 0), { type: 'bid.start', lot: mkLot({ ...QUIET, id: 'l1' }), hall }).state;
    expect(g.bidding.sessions.length).toBe(1);
    expect($(mount(g), 'story')).toBeNull();
  });

  it('у баннера обучения — мини-портрет наставника', () => {
    const root = mount();
    expect($(root, 'tutorial')!.querySelector('.portrait-small')).not.toBeNull();
  });

  it('текст печатается по буквам: первый тап допечатывает реплику, второй — дальше', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    try {
      const root = mount();
      const full = t(prologue.lines[0]!.textKey);
      expect($(root, 'story-line')!.textContent!.length).toBeLessThan(full.length);
      $(root, 'story-next')!.click();
      await vi.waitFor(() => expect($(root, 'story-line')!.textContent).toBe(full));
      $(root, 'story-next')!.click();
      await vi.waitFor(() => expect($(root, 'story')!.dataset.line).toBe('1'));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
