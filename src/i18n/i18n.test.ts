import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { dictionaries, loadLocale, LOCALES, t, type Dictionary } from './index';
import { formatDuration, formatYen } from './format';

describe('t()', () => {
  it('простая строка', () => expect(t('nav.auction')).toBe('Аукцион'));
  it('нет ключа → возвращает ключ', () => expect(t('no.such.key')).toBe('no.such.key'));

  it.each([
    [0, '0 машин'],
    [1, '1 машина'],
    [2, '2 машины'],
    [4, '4 машины'],
    [5, '5 машин'],
    [11, '11 машин'],
    [12, '12 машин'],
    [21, '21 машина'],
    [22, '22 машины'],
    [25, '25 машин'],
    [101, '101 машина'],
    [111, '111 машин'],
  ])('плюрал для русского: %i', (count, expected) => {
    expect(t('car.count', { count })).toBe(expected);
  });

  it('подставляет параметры, неизвестные плейсхолдеры оставляет', () => {
    expect(t('day.count', { count: 3 })).toBe('3 дня');
  });
});

describe('formatYen', () => {
  it('форматирует через Intl без дробной части', () => {
    const s = formatYen(1234567);
    expect(s).toContain('1');
    expect(s).toMatch(/234\D?567/);
    expect(s).not.toMatch(/[.,]\d{2}$/);
  });
});

// ---- полнота ключей ----
await Promise.all(LOCALES.map(loadLocale)); // словари кроме ru грузятся по требованию
const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'];
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
const formsOf = (e: Dictionary[string]) => (typeof e === 'string' ? [e] : Object.values(e));

describe('полнота словарей', () => {
  const base = dictionaries.ru;

  it('есть хотя бы ru', () => expect(LOCALES).toContain('ru'));

  for (const l of LOCALES) {
    const dict = dictionaries[l]!;

    it(`${l}: те же ключи, что в ru`, () => {
      expect(Object.keys(dict).sort()).toEqual(Object.keys(base).sort());
    });

    it(`${l}: тип записи (строка/плюрал) совпадает с ru`, () => {
      for (const k of Object.keys(base)) {
        expect(typeof dict[k], k).toBe(typeof base[k]);
      }
    });

    it(`${l}: плюралы содержат все нужные формы языка`, () => {
      const needed = new Intl.PluralRules(l).resolvedOptions().pluralCategories;
      for (const [k, e] of Object.entries(dict)) {
        if (typeof e === 'string') continue;
        for (const c of needed) expect(e, `${k}.${c}`).toHaveProperty(c);
        for (const c of Object.keys(e)) expect(PLURAL_CATEGORIES, `${k}.${c}`).toContain(c);
      }
    });

    it(`${l}: плейсхолдеры совпадают с ru`, () => {
      for (const k of Object.keys(base)) {
        const want = [...new Set(formsOf(base[k]!).flatMap(placeholders))];
        for (const form of formsOf(dict[k]!)) {
          expect([...new Set(placeholders(form))], `${l}:${k}`).toEqual(want);
        }
      }
    });
  }
});

// ---- ключи, используемые в коде, существуют ----
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('использование ключей', () => {
  const src = join(__dirname, '..');
  const files = walk(src).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts'));

  it("все t('key') и *Key в коде и данных есть в ru.json", () => {
    const used = new Set<string>();
    for (const f of files) {
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const m of code.matchAll(/\bt\(\s*'([a-z][\w.]*)'/g)) used.add(m[1]!);
    }
    for (const f of walk(join(src, 'data')).filter((x) => x.endsWith('.json'))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/"\w*Key"\s*:\s*"([^"]+)"/g)) used.add(m[1]!);
    }
    const missing = [...used].filter((k) => !(k in dictionaries.ru));
    expect(missing).toEqual([]);
  });

  it('каждый ключ ru.json где-то упомянут: в коде, в данных или префиксом составного ключа', () => {
    // Тесты тоже считаются: `car.count` и `day.count` — образцы для проверки плюралов.
    const texts = [
      ...walk(src).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => readFileSync(f, 'utf8')),
      ...walk(src).filter((f) => f.endsWith('.json') && !f.includes(`${join('src', 'i18n')}`)).map((f) => readFileSync(f, 'utf8')),
    ].join('\n');
    // Составные ключи: `weekday.${d}` или 'car.class.' + c — всё под таким префиксом считается упомянутым.
    const prefixes = [...texts.matchAll(/`([a-z][\w.]*\.)\$\{/g), ...texts.matchAll(/['"]([a-z][\w.]*\.)['"]\s*\+/g)].map((m) => m[1]!);
    const quoted = new Set([...texts.matchAll(/['"`]([a-z][\w.]*)['"`]/g)].map((m) => m[1]!));
    const unused = Object.keys(dictionaries.ru).filter((k) => !quoted.has(k) && !prefixes.some((p) => k.startsWith(p)));
    expect(unused).toEqual([]);
  });
});

describe('formatDuration', () => {
  it.each([[0, '0:00'], [999, '0:01'], [1000, '0:01'], [65_000, '1:05'], [3_600_000, '1:00:00'], [3_725_000, '1:02:05'], [-5, '0:00']])('%i мс → %s', (ms, s) => {
    expect(formatDuration(ms)).toBe(s);
  });
});
