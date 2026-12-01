import { create } from 'zustand';
import type { Tab } from './gameStore';

/** Какой раздел открыт на вкладке-меню (не часть сейва). Нет записи — показано само меню. */
interface NavStore {
  sections: Partial<Record<Tab, string>>;
  open(tab: Tab, id: string): void;
  close(tab: Tab): void;
}

export const useNav = create<NavStore>((set) => ({
  sections: {},
  open: (tab, id) => set((s) => ({ sections: { ...s.sections, [tab]: id } })),
  close: (tab) =>
    set((s) => {
      if (!(tab in s.sections)) return s;
      const { [tab]: _closed, ...rest } = s.sections;
      return { sections: rest };
    }),
}));
