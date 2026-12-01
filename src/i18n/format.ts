import { currentLocale } from './index';

/**
 * Форматтеры Intl дорого создавать (десятки микросекунд), а суммы рисуются на каждом тике торгов десятками,
 * поэтому они кэшируются по (язык, вид). Смена языка просто берёт форматтеры другого ключа.
 */
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function numberFormat(kind: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${currentLocale()}|${kind}`;
  let f = numberFormats.get(key);
  if (!f) numberFormats.set(key, (f = new Intl.NumberFormat(currentLocale(), options)));
  return f;
}

/** Деньги игрока — целые йены, форматируются через Intl. */
export function formatYen(amount: number): string {
  return numberFormat('yen', { style: 'currency', currency: 'JPY', maximumFractionDigits: 0 }).format(amount);
}

/** Доля → проценты целым числом: 0.07 → «7%». */
export function formatPercent(share: number, digits = 0): string {
  return numberFormat(`pct${digits}`, { style: 'percent', maximumFractionDigits: digits }).format(share);
}

/** Сумма в валюте по коду ISO (₽, ₮, сом, NZ$…): для цен дилеров в их деньгах. */
export function formatCurrency(amount: number, code: string): string {
  return numberFormat(`cur:${code}`, { style: 'currency', currency: code, maximumFractionDigits: 0 }).format(amount);
}

/** Курс: «1,62» — иен за единицу валюты (больше знаков для мелких валют вроде тугрика). */
export function formatRate(rate: number): string {
  return numberFormat('rate', { maximumSignificantDigits: 3 }).format(rate);
}

export function formatNumber(n: number): string {
  return numberFormat('num', {}).format(n);
}

/** Дата и время коротко («01.12.2026, 14:20»): когда снята копия или записан сейв — их может быть несколько за день. */
export function formatDateTime(ms: number): string {
  const l = currentLocale();
  let f = dateFormats.get(l);
  if (!f) dateFormats.set(l, (f = new Intl.DateTimeFormat(l, { dateStyle: 'short', timeStyle: 'short' })));
  return f.format(ms);
}

/** m:ss (или h:mm:ss) — оставшееся время без единицы измерения. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
