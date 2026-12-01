import { create } from 'zustand';

/** Что известно об устройстве (не часть сейва). */
interface DeviceStore {
  /** Хранилище постоянное (true), браузер отказал (false), неизвестно или API нет (null). */
  storagePersisted: boolean | null;
  /** Игра запущена с экрана «Домой». */
  standalone: boolean;
  set(patch: Partial<Omit<DeviceStore, 'set'>>): void;
}

export const useDevice = create<DeviceStore>((set) => ({
  storagePersisted: null,
  standalone: false,
  set: (patch) => set(patch),
}));
