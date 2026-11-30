import { create } from 'zustand';
import { NO_FILTER, type LotFilter } from '../core/lots/filter';

/** Состояние экрана аукциона (не часть сейва): фильтры и открытый лист. */
interface AuctionUi {
  filter: LotFilter;
  selectedLotId: string | null;
  setFilter(patch: Partial<LotFilter>): void;
  select(id: string | null): void;
}

export const useAuctionUi = create<AuctionUi>((set) => ({
  filter: NO_FILTER,
  selectedLotId: null,
  setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),
  select: (selectedLotId) => set({ selectedLotId }),
}));
