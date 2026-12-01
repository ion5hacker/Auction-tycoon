import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { palettes } from './assets';
import { THEMES } from '../schemas/scene';

const css = readFileSync(join(__dirname, '../ui/styles.css'), 'utf8');

/** Тело блока CSS-переменных темы: `:root { … }` для темы по умолчанию, `:root[data-theme='x'] { … }` для остальных. */
function block(theme: string): string {
  const head = theme === THEMES[0] ? ':root {' : `:root[data-theme='${theme}'] {`;
  const start = css.indexOf(head);
  expect(start, theme).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('\n}', start));
}

/** Относительная яркость и контраст по WCAG 2. */
const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('темы оформления', () => {
  it.each(THEMES)('%s: CSS-переменные совпадают с палитрой канваса, рамка панелей — в цветах темы', (theme) => {
    const body = block(theme);
    const p = palettes[theme];
    for (const [name, hex] of Object.entries(p)) expect(body, `${theme} --c-${name}`).toContain(`--c-${name}: ${hex};`);
    for (const name of ['ink', 'mist', 'night']) expect(body, `${theme} frame ${name}`).toContain(`fill='%23${p[name]!.slice(1)}'`);
  });

  it.each(THEMES)('%s: контраст основного текста и акцентов ≥ 4,5:1', (theme) => {
    const p = palettes[theme];
    const pairs: [string, string][] = [
      ...(['snow', 'white', 'gold'] as const).flatMap((fg) => (['ink', 'night', 'dusk'] as const).map((bg) => [fg, bg] as [string, string])),
      ['mist', 'ink'], ['mist', 'night'],
      ['ink', 'gold'], ['ink', 'neon'], ['ink', 'amber'],
    ];
    for (const [fg, bg] of pairs) expect(contrast(p[fg]!, p[bg]!), `${theme}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it('в CSS нет цветов мимо палитры (кроме переменных тем)', () => {
    const outside = css.replace(/:root(\[data-theme='[a-z]+'\])? \{[\s\S]*?\n\}/g, '');
    expect(outside.match(/#[0-9a-f]{6}|rgba?\(/gi)).toBeNull();
  });
});
