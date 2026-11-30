import { currentLocale } from './index';

/** Деньги игрока — целые йены, форматируются через Intl. */
export function formatYen(amount: number): string {
  return new Intl.NumberFormat(currentLocale(), {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Доля → проценты целым числом: 0.07 → «7%». */
export function formatPercent(share: number): string {
  return new Intl.NumberFormat(currentLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(share);
}

/** Сумма в валюте по коду ISO (₽, ₮, сом, NZ$…): для цен дилеров в их деньгах. */
export function formatCurrency(amount: number, code: string): string {
  return new Intl.NumberFormat(currentLocale(), { style: 'currency', currency: code, maximumFractionDigits: 0 }).format(amount);
}

/** Курс: «1,62» — иен за единицу валюты (больше знаков для мелких валют вроде тугрика). */
export function formatRate(rate: number): string {
  return new Intl.NumberFormat(currentLocale(), { maximumSignificantDigits: 3 }).format(rate);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat(currentLocale()).format(n);
}

export function formatDate(ms: number): string {
  return new Intl.DateTimeFormat(currentLocale(), { dateStyle: 'medium' }).format(ms);
}

/** m:ss (или h:mm:ss) — оставшееся время без единицы измерения. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
