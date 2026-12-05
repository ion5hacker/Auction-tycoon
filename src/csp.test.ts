import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SUPABASE_URL } from './cloud/project';
import { buildCsp, cspMetaTag } from './csp';

const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `))?.slice(name.length + 1).split(' ');

describe('политика безопасности страницы', () => {
  const csp = buildCsp(DEFAULT_SUPABASE_URL);
  it('скрипты и стили — только свои, без inline и eval', () => {
    expect(directive(csp, 'script-src')).toEqual(["'self'"]);
    expect(directive(csp, 'style-src')).toEqual(["'self'"]);
    expect(csp).not.toMatch(/unsafe-(inline|eval)/);
    expect(directive(csp, 'object-src')).toEqual(["'none'"]);
  });
  it('сеть — только свой домен и проект Supabase (https и realtime)', () => {
    const host = new URL(DEFAULT_SUPABASE_URL).host;
    expect(directive(csp, 'connect-src')).toEqual(["'self'", `https://${host}`, `wss://${host}`]);
    expect(directive(buildCsp('https://other.supabase.co/'), 'connect-src')).toEqual(["'self'", 'https://other.supabase.co', 'wss://other.supabase.co']);
  });
  it('не https — ошибка сборки; meta-тег экранирует кавычки', () => {
    expect(() => buildCsp('http://x.supabase.co')).toThrow();
    expect(cspMetaTag(DEFAULT_SUPABASE_URL)).toMatch(/^<meta http-equiv="Content-Security-Policy" content="default-src 'self'; [^"]+" \/>$/);
  });
  it('адрес страницы (и что после входа по ссылке из письма бывает в нём) не уходит другим сайтам в Referer', () => {
    const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
    expect(html).toContain('<meta name="referrer" content="no-referrer" />');
  });
});
