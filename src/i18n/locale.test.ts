// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeAll, beforeEach } from 'vitest';
import { currentLocale, loadLocale, onLocaleChange, setLocale, t } from './index';
import { formatDateTime, formatNumber, formatYen } from './format';
import { chooseLocale, detectLocale, initLocale, storedLocale } from './locale';

beforeAll(async () => void (await loadLocale('en')));
beforeEach(() => localStorage.clear());
afterEach(() => {
  setLocale('ru');
  localStorage.clear();
});

describe('английский', () => {
  it.each([
    [0, '0 cars'],
    [1, '1 car'],
    [2, '2 cars'],
    [21, '21 cars'],
  ])('плюрал: %i', (count, expected) => {
    expect(t('car.count', { count }, 'en')).toBe(expected);
  });

  it('t() берёт язык по умолчанию из setLocale', () => {
    expect(t('nav.auction')).toBe('Аукцион');
    setLocale('en');
    expect(t('nav.auction')).toBe('Auction');
  });

  it('японские замечания не переводятся', () => {
    expect(t('remark.oil_leak.ja', undefined, 'en')).toBe(t('remark.oil_leak.ja', undefined, 'ru'));
  });

  it('форматы идут по языку: деньги и числа (кэш форматтеров не залипает на прежнем языке)', () => {
    setLocale('en');
    expect(formatYen(1234567)).toMatch(/1,234,567/);
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatDateTime(Date.UTC(2026, 0, 5, 12, 7))).toMatch(/1\/5\/26.*:07/);
    setLocale('ru');
    expect(formatNumber(1234567)).toMatch(/^1\s234\s567$/);
    expect(formatDateTime(Date.UTC(2026, 0, 5, 12, 7))).toMatch(/05\.01\.2026.*:07/);
  });
});

describe('выбор языка', () => {
  it('detectLocale: русский → ru, остальные → en, пусто → ru', () => {
    expect(detectLocale(['ru-RU', 'en'])).toBe('ru');
    expect(detectLocale(['en-US'])).toBe('en');
    expect(detectLocale(['ja-JP'])).toBe('en');
    expect(detectLocale([])).toBe('ru');
  });

  it('chooseLocale применяет, запоминает и ставит lang/title', async () => {
    const seen: string[] = [];
    const off = onLocaleChange((l) => seen.push(l));
    await chooseLocale('en');
    off();
    expect(currentLocale()).toBe('en');
    expect(seen).toEqual(['en']);
    expect(storedLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('Auction Tycoon');
  });

  it('initLocale берёт сохранённый выбор раньше языка устройства', async () => {
    localStorage.setItem('at.locale', 'en');
    expect(await initLocale()).toBe('en');
    expect(currentLocale()).toBe('en');
  });

  it('мусор в хранилище игнорируется', () => {
    localStorage.setItem('at.locale', 'xx');
    expect(storedLocale()).toBeNull();
  });

  it('повторный выбор того же языка не уведомляет подписчиков', () => {
    let n = 0;
    const off = onLocaleChange(() => n++);
    setLocale('ru');
    off();
    expect(n).toBe(0);
  });
});
