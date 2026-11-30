import { LOCALES, setLocale, t, type Locale } from './index';

const KEY = 'at.locale';

export const isLocale = (v: unknown): v is Locale => (LOCALES as readonly unknown[]).includes(v);

/** Язык по умолчанию: русские системные настройки → ru, всё остальное → en. */
export function detectLocale(languages: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages ?? []): Locale {
  const first = languages[0]?.toLowerCase() ?? 'ru';
  return first.startsWith('ru') ? 'ru' : first.startsWith('en') ? 'en' : languages.length ? 'en' : 'ru';
}

/** Сохранённый выбор игрока (localStorage может быть недоступен: приватный режим, отключённые данные). */
export function storedLocale(): Locale | null {
  try {
    const v = localStorage.getItem(KEY);
    return isLocale(v) ? v : null;
  } catch {
    return null;
  }
}

/** Подставляет язык в документ: атрибут lang и заголовок вкладки. */
export function applyLocaleToDocument(l: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = l;
  document.title = t('app.title', undefined, l);
}

/** При запуске: сохранённый выбор → язык устройства. */
export function initLocale(): Locale {
  const l = storedLocale() ?? detectLocale();
  setLocale(l);
  applyLocaleToDocument(l);
  return l;
}

/** Выбор игрока: запоминаем и применяем сразу. */
export function chooseLocale(l: Locale): void {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* выбор живёт до перезагрузки */
  }
  setLocale(l);
  applyLocaleToDocument(l);
}
