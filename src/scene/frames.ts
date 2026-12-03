import type { Frame, Palette, Theme } from '../schemas/scene';
import { color } from './draw';
import { frames, paletteFor } from './assets';

/** SVG рамки в цветах темы: по одному пути на цвет, каждый пиксель — квадрат 1×1. */
export function frameSvg(frame: Frame, theme: Theme, palette: Palette = paletteFor(theme)): string {
  const n = frame.rows.length;
  const paths = new Map<string, string>();
  frame.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]!;
      if (ch === '.') continue;
      const hex = color(palette, frame.colors[theme][ch]!);
      paths.set(hex, `${paths.get(hex) ?? ''}M${x} ${y}h1v1h-1z`);
    }
  });
  const body = [...paths].map(([hex, d]) => `<path fill='${hex}' d='${d}'/>`).join('');
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${n}' height='${n}' shape-rendering='crispEdges'>${body}</svg>`;
}

/** CSS-значение `url(...)` для border-image. */
export const frameUrl = (frame: Frame, theme: Theme): string => `url("data:image/svg+xml,${encodeURIComponent(frameSvg(frame, theme))}")`;

/** Переменные рамок темы: `--frame-panel`, `--frame-button`, … — ставятся на корень документа вместе с темой. */
export function frameVars(theme: Theme): Record<string, string> {
  return Object.fromEntries(Object.entries(frames).map(([id, f]) => [`--frame-${id.replaceAll('_', '-')}`, frameUrl(f, theme)]));
}
