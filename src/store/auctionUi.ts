import { create } from 'zustand';
import { auctions } from '../data';
import { NO_FILTER, type LotFilter } from '../core/lots/filter';

/** Состояние экрана аукциона (не часть сейва): фильтры и открытый лист. */
interface AuctionUi {
  filter: LotFilter;
  /** Какой зал показан на вкладке «Аукцион». */
  hallId: string;
  selectedLotId: string | null;
  /** Режим «поручить несколько»: отмеченные лоты (null — режим выключен). */
  batch: string[] | null;
  /** Показаны лоты ближайших следующих торгов зала (только поручения биддеру), а не сегодняшние. */
  ahead: boolean;
  setAhead(on: boolean): void;
  selectHall(id: string): void;
  /** Включить/выключить режим выбора лотов для биддера. */
  toggleBatch(): void;
  /** Отметить лот или снять отметку. */
  pick(id: string): void;
  setFilter(patch: Partial<LotFilter>): void;
  select(id: string | null): void;
}

export const useAuctionUi = create<AuctionUi>((set) => ({
  filter: NO_FILTER,
  hallId: auctions[0]!.id,
  selectedLotId: null,
  batch: null,
  ahead: false,
  setAhead: (ahead) => set({ ahead, selectedLotId: null, batch: null }),
  selectHall: (hallId) => set({ hallId, selectedLotId: null, batch: null, ahead: false }),
  toggleBatch: () => set((s) => ({ batch: s.batch ? null : [] })),
  pick: (id) => set((s) => (s.batch ? { batch: s.batch.includes(id) ? s.batch.filter((x) => x !== id) : [...s.batch, id] } : s)),
  setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),
  select: (selectedLotId) => set({ selectedLotId }),
}));
