// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { frames, palettes } from './assets';
import { frameSvg, frameVars } from './frames';
import { applyThemeToDocument } from '../store/themeStore';
import { THEMES } from '../schemas/scene';

const css = ['styles.css', 'screens.css', 'auction.css', 'garage.css'].map((f) => readFileSync(join(__dirname, '../ui', f), 'utf8')).join('\n');

const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const cssName = (id: string) => `--frame-${id.replaceAll('_', '-')}`;

describe('пиксельные рамки', () => {
  it('есть панель, карточка лота, диалог сюжета, кнопка и нажатая кнопка', () => {
    expect(Object.keys(frames).sort()).toEqual(['button', 'button_down', 'card', 'panel', 'story']);
  });

  it.each(THEMES)('%s: цвета рамок — имена палитры темы, SVG только из её цветов', (theme) => {
    const p = palettes[theme];
    for (const [id, f] of Object.entries(frames)) {
      for (const name of Object.values(f.colors[theme])) expect(p, `${id}: ${name}`).toHaveProperty([name]);
      const used = [...frameSvg(f, theme).matchAll(/fill='(#[0-9a-f]{6})'/g)].map((m) => m[1]);
      expect(used.length, id).toBeGreaterThan(0);
      for (const hex of used) expect(Object.values(p), `${id} ${hex}`).toContain(hex);
    }
  });

  it.each(THEMES)('%s: текст на заливке рамки читается (контраст ≥ 4,5:1)', (theme) => {
    const p = palettes[theme];
    for (const [id, f] of Object.entries(frames)) {
      const fill = f.colors[theme].f;
      for (const fg of f.text) expect(contrast(p[fg]!, p[fill!]!), `${theme} ${id}: ${fg} on ${fill}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('у каждой темы свой набор: рамки панелей разных тем различаются', () => {
    expect(new Set(THEMES.map((t) => frameVars(t)['--frame-panel'])).size).toBe(THEMES.length);
  });

  it('скошенные углы у панели, золотая внутренняя рамка у диалога, у нажатой кнопки кромка перевёрнута', () => {
    expect(frames.panel!.rows[0]!.startsWith('..')).toBe(true);
    expect(frames.story!.colors.evening.g).toBe('gold');
    const [up, down] = [frames.button!, frames.button_down!];
    expect(up.rows[1]![1]).toBe('h'); // светлая кромка сверху-слева
    expect(down.rows[1]![1]).toBe('s'); // нажата: тень сверху-слева
  });

  it('CSS: каждая рамка используется с её углом и только целым масштабом ×2', () => {
    for (const [id, f] of Object.entries(frames)) {
      const m = [...css.matchAll(new RegExp(`var\\(${cssName(id)}\\)\\s*(\\d+)?(?: fill)?(?: / (\\d+)px)?`, 'g'))];
      expect(m.length, id).toBeGreaterThan(0);
      for (const [, slice, width] of m) {
        if (slice === undefined) continue; // border-image-source у нажатой кнопки: угол и ширина — от обычной
        expect(Number(slice), id).toBe(f.slice);
        expect(Number(width), id).toBe(f.slice * 2);
      }
    }
    expect(css).not.toMatch(/--frame:/); // старая рамка из CSS убрана
  });

  it('тема ставит переменные рамок на корень документа', () => {
    for (const theme of THEMES) {
      applyThemeToDocument(theme);
      for (const id of Object.keys(frames)) expect(document.documentElement.style.getPropertyValue(cssName(id))).toBe(frameVars(theme)[cssName(id)]);
    }
  });
});
