// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from './App';
import { useGame, time } from '../store/gameStore';
import { createInitialState } from '../core/state';
import { balance } from '../data';
import { t } from '../i18n';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
const MIN = 60_000;
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const start = (nowMs: number) => {
  time.now = () => nowMs;
  useGame.setState({ game: createInitialState('away', 0), tab: 'office', saveEnabled: false, report: null });
};

describe('сводка «пока тебя не было»', () => {
  beforeEach(() => start(0));

  it('T9: часы назад и обратно — ни лишнего времени, ни окна (долг переживает перезапуск через сейв)', () => {
    const H = 60 * MIN;
    useGame.getState().catchUp(10 * H); // честно отсутствовал 10 ч
    const played = useGame.getState().game.clock.gameMs;
    useGame.setState({ report: null });
    useGame.getState().catchUp(0); // перевёл часы назад на 10 ч
    const saved = JSON.parse(JSON.stringify(useGame.getState().game)); // закрыл игру
    useGame.setState({ game: saved });
    useGame.getState().catchUp(10 * H + 2 * MIN); // вернул часы: на деле прошло 2 минуты
    expect(useGame.getState().game.clock.gameMs - played).toBe(2 * MIN);
    expect(useGame.getState().report).toBeNull();
  });
  it('короткое отсутствие: окна нет', () => {
    useGame.getState().catchUp((balance.offlineReport.minAwayMinutes - 1) * MIN);
    expect(useGame.getState().report).toBeNull();
    expect($(mount(), 'away')).toBeNull();
  });
  it('долгое отсутствие: окно с временем и деньгами; кнопка закрывает его', async () => {
    useGame.getState().catchUp(30 * MIN);
    const r = useGame.getState().report!;
    expect(r.awayMs).toBe(30 * MIN);
    const root = mount();
    expect($(root, 'away')).not.toBeNull();
    expect($(root, 'away-money')!.textContent).toContain(t('away.money', { delta: '' }).replace(/\s*$/, ''));
    expect($(root, 'away-time')).not.toBeNull();
    $(root, 'away-close')!.click();
    expect(useGame.getState().report).toBeNull();
  });
  it('лимит офлайн-прогресса: время обрезано и помечено', () => {
    useGame.getState().catchUp((balance.maxOfflineHours + 5) * 60 * MIN);
    const r = useGame.getState().report!;
    expect(r.capped).toBe(true);
    expect(r.awayMs).toBe(balance.maxOfflineHours * 60 * MIN);
  });
});
