import { create } from 'zustand';
import { paletteFor } from '../scene/assets';
import { THEMES, type Theme } from '../schemas/scene';

const KEY = 'at.theme';

const isTheme = (v: unknown): v is Theme => (THEMES as readonly unknown[]).includes(v);

/** Сохранённый выбор (localStorage может быть недоступен: приватный режим). Нет выбора — тема по умолчанию. */
export function storedTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return isTheme(v) ? v : THEMES[0];
  } catch {
    return THEMES[0];
  }
}

/** Тема в документе: атрибут для CSS-переменных и цвет панели браузера. */
export function applyThemeToDocument(theme: Theme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paletteFor(theme).ink!);
}

/** Тема оформления: настройка устройства, как язык (не часть сейва). */
interface ThemeStore {
  theme: Theme;
  setTheme(theme: Theme): void;
}

export const useTheme = create<ThemeStore>((set) => ({
  theme: storedTheme(),
  setTheme: (theme) => {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // storage unavailable: the choice lasts for this session
    }
    applyThemeToDocument(theme);
    set({ theme });
  },
}));

/** Палитра текущей темы — для канвасов (офис, карта, портреты). */
export const usePalette = () => useTheme((s) => paletteFor(s.theme));
