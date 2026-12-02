// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { HelpPanel } from './HelpPanel';
import { helpTable } from './tables';
import { achievements, auctions, balance, banks, carriers, help, ranks, rivals } from '../../data';
import { formatYen } from '../../i18n/format';
import { HELP_TABLES } from '../../schemas/help';
import ruRaw from '../../i18n/ru.json';
import enRaw from '../../i18n/en.json';

const ru = ruRaw as unknown as Record<string, string>;
const en = enRaw as unknown as Record<string, string>;
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

describe('записки Гэна: данные и таблицы', () => {
  it('каждый текст статьи есть в ru и en; каждая таблица хоть раз используется', () => {
    const used = new Set<string>();
    for (const a of help) {
      expect(ru[a.titleKey] && en[a.titleKey], a.titleKey).toBeTruthy();
      for (const b of a.blocks) {
        if ('text' in b) expect(ru[b.text] && en[b.text], b.text).toBeTruthy();
        else used.add(b.table);
      }
    }
    expect([...used].sort()).toEqual([...HELP_TABLES].sort());
  });

  it('таблицы — из данных игры: строк столько же, сколько записей; числа совпадают', () => {
    expect(helpTable('halls').rows).toHaveLength(auctions.length);
    expect(helpTable('ranks').rows).toHaveLength(ranks.length);
    expect(helpTable('carriers').rows).toHaveLength(carriers.length);
    expect(helpTable('trust').rows).toHaveLength(balance.trust.levels.length);
    expect(helpTable('rivals').rows).toHaveLength(rivals.length);
    expect(helpTable('rivals').rows[0]![2]).toBe(formatYen(rivals[0]!.budget.cap));
    expect(helpTable('banks').rows).toHaveLength(banks.length);
    expect(helpTable('legacy').rows).toHaveLength(achievements.filter((a) => a.legacy).length);
    const grades = helpTable('grades').rows;
    expect(grades.map((r) => r[0])).toEqual(balance.lots.gradeOrder);
    const five = grades.find((r) => r[0] === '5')!;
    const pct = Math.round((balance.market.gradeMultiplier['5']! / balance.market.gradeMultiplier['4']! - 1) * 100);
    expect(five[2]).toContain(String(pct));
    const s = helpTable('defectCounts').rows.find((r) => r[0] === 'S')!;
    expect(s[1]).toBe(String(balance.lots.defects.countByGrade['S']!.min));
  });
});

describe('записки Гэна: интерфейс', () => {
  it('список → статья → назад; в текстах нет неподставленных {…}', async () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<HelpPanel />, root);
    for (const a of help) {
      $(root, `help-open-${a.id}`)!.click();
      await vi.waitFor(() => expect($(root, `help-article-${a.id}`)).not.toBeNull());
      const text = $(root, `help-article-${a.id}`)!.textContent!;
      expect(text, a.id).not.toMatch(/\{[a-z]+\}/);
      for (const b of a.blocks) if ('table' in b) expect($(root, `help-table-${b.table}`), `${a.id}/${b.table}`).not.toBeNull();
      $(root, 'help-back')!.click();
      await vi.waitFor(() => expect($(root, 'help')).not.toBeNull());
    }
  });
});

describe('записки Гэна: доверие', () => {
  it('малые бонусы первого предложения видны с десятыми, а не как «+0 %»', () => {
    const rows = helpTable('trust').rows;
    const second = balance.trust.levels[1]!;
    expect(second.openingBonus).toBeGreaterThan(0);
    expect(rows[1]![2]).not.toMatch(/^\+?0\s?%$/);
  });
});
