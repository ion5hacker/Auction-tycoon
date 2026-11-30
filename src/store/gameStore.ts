import { create } from 'zustand';
import { balance } from '../data';
import { advanceClock, hoursToMs } from '../core/clock';
import { createInitialState, type GameState } from '../core/state';

export type Tab = 'office' | 'auction' | 'garage' | 'shipping' | 'dealers';
export const TABS: readonly Tab[] = ['office', 'auction', 'garage', 'shipping', 'dealers'];

export interface GameStore {
  game: GameState;
  tab: Tab;
  /** false — сейв не удалось прочитать; автосейв отключён, чтобы не затереть его. */
  saveEnabled: boolean;
  setTab(tab: Tab): void;
  setGame(game: GameState): void;
  /** Двигает игровые часы до `nowMs` (с лимитом офлайн-прогресса из balance.json). */
  tick(nowMs: number): void;
  setSaveEnabled(on: boolean): void;
}

export const useGame = create<GameStore>((set) => ({
  game: createInitialState('new', 0),
  tab: 'office',
  saveEnabled: true,
  setTab: (tab) => set({ tab }),
  setGame: (game) => set({ game }),
  tick: (nowMs) =>
    set((s) => ({
      game: { ...s.game, clock: advanceClock(s.game.clock, nowMs, hoursToMs(balance.maxOfflineHours)).clock },
    })),
  setSaveEnabled: (saveEnabled) => set({ saveEnabled }),
}));
