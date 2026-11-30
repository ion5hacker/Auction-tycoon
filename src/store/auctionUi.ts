import { create } from 'zustand';
import { auctions } from '../data';
import { NO_FILTER, type LotFilter } from '../core/lots/filter';

/** Состояние экрана аукциона (не часть сейва): фильтры и открытый лист. */
interface AuctionUi {
  filter: LotFilter;
  /** Какой зал показан на вкладке «Аукцион». */
  hallId: string;
  selectedLotId: string | null;
  selectHall(id: string): void;
  setFilter(patch: Partial<LotFilter>): void;
  select(id: string | null): void;
}

export const useAuctionUi = create<AuctionUi>((set) => ({
  filter: NO_FILTER,
  hallId: auctions[0]!.id,
  selectedLotId: null,
  selectHall: (hallId) => set({ hallId, selectedLotId: null }),
  setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),
  select: (selectedLotId) => set({ selectedLotId }),
}));
