import { create } from 'zustand';

/** Новая версия игры скачана и ждёт (не часть сейва). `apply` — записать сейв и перезапуститься на новой версии. */
interface UpdateStore {
  apply: (() => Promise<void>) | null;
  set(patch: Partial<Omit<UpdateStore, 'set'>>): void;
}

export const useUpdate = create<UpdateStore>((set) => ({
  apply: null,
  set: (patch) => set(patch),
}));
