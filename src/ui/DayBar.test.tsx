// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { createInitialState } from '../core/state';
import { balance } from '../data';
import { t } from '../i18n';
import { time, useGame } from '../store/gameStore';
import { DayBar } from './DayBar';

const DAY = balance.dayLengthMinutes * 60_000;
const T0 = 1_000_000;
let now = T0;
const realNow = time.now;
const $ = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[data-testid=${id}]`)!;
function mount(gameMs: number) {
  const g = createInitialState('day-bar', 0);
  useGame.setState({ game: { ...g, clock: { gameMs, lastRealMs: T0, rewindDebtMs: 0 } } });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<DayBar />, root);
  return root;
}

beforeEach(() => {
  now = T0;
  time.now = () => now;
});
afterEach(() => void (time.now = realNow));

describe('день в шапке', () => {
  it('номер дня, день недели, сколько до смены и полоска', () => {
    const root = mount(2 * DAY + DAY / 4);
    expect($(root, 'day-label').textContent).toBe(t('day.label', { day: 3, weekday: t('weekday.3'), month: t('month.4') }));
    expect($(root, 'day-left').textContent).toBe(t('day.left', { time: '15:00' }));
    expect(root.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('25');
    expect($(root, 'day-bar').className).not.toContain('day-ending');
  });

  it('последние минуты дня подсвечены', () => {
    const root = mount(DAY - balance.dayEndWarnMinutes * 60_000 + 1000);
    expect($(root, 'day-bar').className).toContain('day-ending');
    expect($(root, 'day-left').textContent).toBe(t('day.ending', { time: '1:59' }));
  });

  it('тикает сам: реальное время идёт — отсчёт и смена дня, стор не трогается', async () => {
    const root = mount(DAY - 2000);
    const game = useGame.getState().game;
    now = T0 + 3000;
    await vi.waitFor(() => expect($(root, 'day-label').textContent).toBe(t('day.label', { day: 2, weekday: t('weekday.2'), month: t('month.4') })), { timeout: 2000 });
    expect($(root, 'day-left').textContent).toBe(t('day.left', { time: '19:59' }));
    expect(useGame.getState().game).toBe(game);
  });
});
