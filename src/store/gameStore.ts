import { create } from 'zustand';
import { balance } from '../data';
import { advanceClock, hoursToMs } from '../core/clock';
import { createInitialState, type GameState } from '../core/state';
import type { Lot } from '../core/lots/types';
import { biddingSystem } from '../core/systems/bidding';
import type { AuctionHall } from '../schemas/auctions';

export type Tab = 'office' | 'auction' | 'garage' | 'shipping' | 'dealers';
export const TABS: readonly Tab[] = ['office', 'auction', 'garage', 'shipping', 'dealers'];

/** Источник реального времени; в тестах подменяется, чтобы управлять торгами. */
export const time = { now: (): number => Date.now() };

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
  /** Входит в живые торги по лоту. */
  startBid(lot: Lot, hall: AuctionHall): void;
  /** Ставка игрока: сначала догоняем время, потом ставим. */
  placeBid(): void;
}

export const useGame = create<GameStore>((set) => ({
  game: createInitialState('new', 0),
  tab: 'office',
  saveEnabled: true,
  setTab: (tab) => set({ tab }),
  setGame: (game) => set({ game }),
  tick: (nowMs) =>
    set((s) => {
      const clock = advanceClock(s.game.clock, nowMs, hoursToMs(balance.maxOfflineHours)).clock;
      return { game: biddingSystem({ ...s.game, clock }, { type: 'bid.tick' }).state };
    }),
  setSaveEnabled: (saveEnabled) => set({ saveEnabled }),
  startBid: (lot, hall) => {
    useGame.getState().tick(time.now());
    set((s) => ({ game: biddingSystem(s.game, { type: 'bid.start', lot, hall }).state }));
  },
  placeBid: () => {
    useGame.getState().tick(time.now());
    set((s) => ({ game: biddingSystem(s.game, { type: 'bid.place' }).state }));
  },
}));
