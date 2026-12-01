import { describe, expect, it } from 'vitest';
import { remarks } from './index';
import { JARGON_ROOTS } from '../schemas/remarks';
import ruRaw from '../i18n/ru.json';
import enRaw from '../i18n/en.json';

const ru = ruRaw as unknown as Record<string, string>;
const en = enRaw as unknown as Record<string, string>;

describe('аукционный жаргон', () => {
  it('у каждого замечания есть жаргон из корней словаря, только латиница, без японских символов', () => {
    for (const r of remarks) {
      for (const [lang, dict] of [['ru', ru], ['en', en]] as const) {
        const text = dict[r.jargonKey];
        expect(text, `${lang}: ${r.jargonKey}`).toBeDefined();
        expect(text).toMatch(/^[A-Z][A-Z ·-]*$/);
        for (const word of text!.split(/[ ·-]+/)) expect(JARGON_ROOTS, `${r.id}: ${word}`).toHaveProperty([word]);
      }
    }
  });

  it('жаргон одинаков во всех языках и не совпадает с переводом; у разных замечаний — разный', () => {
    const texts = remarks.map((r) => ru[r.jargonKey]);
    expect(new Set(texts).size).toBe(remarks.length);
    for (const r of remarks) {
      expect(en[r.jargonKey]).toBe(ru[r.jargonKey]);
      expect(ru[r.jargonKey]).not.toBe(ru[r.textKey]);
    }
  });
});
