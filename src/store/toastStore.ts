import { create } from 'zustand';

/** Короткое сообщение поверх экрана (ключ i18n). Одно за раз: новое заменяет старое. */
interface ToastStore {
  key: string | null;
  /** Растёт с каждым показом: тот же текст подряд снова запускает таймер скрытия. */
  seq: number;
  show(key: string): void;
  hide(): void;
}

export const useToast = create<ToastStore>((set) => ({
  key: null,
  seq: 0,
  show: (key) => set((s) => ({ key, seq: s.seq + 1 })),
  hide: () => set({ key: null }),
}));
