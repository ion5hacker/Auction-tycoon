import ru from './ru.json';

export const LOCALES = ['ru', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Entry = string | PluralForms;
export type Dictionary = Record<string, Entry>;
export type Params = Record<string, string | number>;

/**
 * Словари грузятся по выбору языка: русский (базовый) — в стартовом бандле, остальные — отдельными чанками.
 * Новый язык — строка здесь и в LOCALES; тест полноты сверит его с ru.
 */
const loaders: Record<Locale, () => Promise<Dictionary>> = {
  ru: async () => ru as Dictionary,
  en: async () => (await import('./en.json')).default as Dictionary,
};

/** Загруженные словари. Пока словаря нет, t() отвечает по-русски. */
export const dictionaries: Partial<Record<Locale, Dictionary>> & { ru: Dictionary } = { ru: ru as Dictionary };

/** Загружает словарь языка (один раз). Перед setLocale нового языка. */
export async function loadLocale(l: Locale): Promise<Dictionary> {
  return (dictionaries[l] ??= await loaders[l]());
}

let locale: Locale = 'ru';

export const currentLocale = (): Locale => locale;
const listeners = new Set<(l: Locale) => void>();
export function setLocale(l: Locale): void {
  if (l === locale) return;
  locale = l;
  for (const fn of listeners) fn(l);
}
/** Подписка на смену языка (для перерисовки UI). Возвращает отписку. */
export function onLocaleChange(fn: (l: Locale) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

const pluralRulesCache = new Map<string, Intl.PluralRules>();
function rules(l: string): Intl.PluralRules {
  let r = pluralRulesCache.get(l);
  if (!r) pluralRulesCache.set(l, (r = new Intl.PluralRules(l)));
  return r;
}

function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

/**
 * t('auction.bid') — простая строка.
 * t('car.count', { count: 5 }) — плюрал: форма выбирается через Intl.PluralRules.
 * Нет ключа → возвращаем сам ключ (виден в UI и ловится тестом).
 */
export function t(key: string, params?: Params, l: Locale = locale): string {
  const entry = (dictionaries[l] ?? dictionaries.ru)[key];
  if (entry === undefined) return key;
  if (typeof entry === 'string') return interpolate(entry, params);
  const count = typeof params?.count === 'number' ? params.count : Number(params?.count ?? 0);
  const form = entry[rules(l).select(count)] ?? entry.other;
  return interpolate(form, params);
}
