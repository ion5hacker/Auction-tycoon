// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { options, render, type VNode } from 'preact';
import { App } from './App';
import { createInitialState } from '../core/state';
import { time, useGame } from '../store/gameStore';
import { DaySummary } from './office/DaySummary';
import { OfficeScene } from './office/OfficeScene';
import { TutorialBanner } from './TutorialBanner';
import { MoneyBar } from './MoneyBar';
import { DayBar } from './DayBar';

/** Counts how many times each component rendered (Preact's `diffed` hook). */
const counts = new Map<unknown, number>();
const prev = options.diffed;
beforeEach(() => {
  counts.clear();
  options.diffed = (vnode: VNode) => {
    counts.set(vnode.type, (counts.get(vnode.type) ?? 0) + 1);
    prev?.(vnode);
  };
});
afterEach(() => void (options.diffed = prev));

const flush = () => new Promise((r) => setTimeout(r, 20));

describe('перерисовки (T2)', () => {
  it('тик торгов (меняются часы и торги) не перерисовывает сводку дня, сцену офиса, обучение и деньги', async () => {
    time.now = () => 1_000_000;
    useGame.setState({ game: createInitialState('renders', 1_000_000), tab: 'office', saveEnabled: true });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<App />, root);
    await flush();
    const before = new Map(counts);
    for (let i = 1; i <= 5; i++) {
      // как useLiveTick: новый объект игры каждые 200 мс, меняются только часы и торги
      useGame.setState((s) => ({ game: { ...s.game, clock: { ...s.game.clock, gameMs: s.game.clock.gameMs + 200 }, bidding: { ...s.game.bidding } } }));
      await flush();
    }
    for (const c of [DaySummary, OfficeScene, TutorialBanner, MoneyBar]) expect(counts.get(c) ?? 0, c.name).toBe(before.get(c) ?? 0);
    expect(counts.get(DayBar)!).toBeGreaterThan(before.get(DayBar)!); // часы в шапке — да, им положено
    await vi.waitFor(() => expect(root.querySelector('[data-testid=summary]')).not.toBeNull());
  });
});
