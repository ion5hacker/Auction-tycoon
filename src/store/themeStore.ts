import { create } from 'zustand';
import { readPref, writePref } from '../prefs';
import { paletteFor } from '../scene/assets';
import { THEMES, type Theme } from '../schemas/scene';

const KEY = 'at.theme';

const isTheme = (v: unknown): v is Theme => (THEMES as readonly unknown[]).includes(v);

/** Сохранённый выбор; нет выбора (или хранилища) — тема по умолчанию. */
function storedTheme(): Theme {
  const v = readPref(KEY);
  return isTheme(v) ? v : THEMES[0];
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
    writePref(KEY, theme);
    applyThemeToDocument(theme);
    set({ theme });
  },
}));

/** Палитра текущей темы — для канвасов (офис, карта, портреты). */
export const usePalette = () => useTheme((s) => paletteFor(s.theme));
