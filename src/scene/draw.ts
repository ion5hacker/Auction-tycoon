import type { Palette, SpriteManifest } from '../schemas/scene';
import type { SceneItem } from './layout';

/** Минимум от CanvasRenderingContext2D, нужный отрисовке (в тестах подменяется записью вызовов). */
export interface Painter {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
}

/** Цвет по имени темы; `#rrggbb` — фиксированный цвет арта, тема его не меняет. */
export const color = (palette: Palette, name: string): string => (name.startsWith('#') ? name : (palette[name] ?? palette.ink ?? '#000000'));

/** Рисует сцену в логических пикселях (1 пиксель = 1 fillRect); масштаб делает CSS целым числом раз. */
export function drawScene(ctx: Painter, items: readonly SceneItem[], palette: Palette, manifest: SpriteManifest, size: readonly [number, number]): void {
  ctx.clearRect(0, 0, size[0], size[1]);
  for (const it of items) {
    if (it.kind === 'rect') {
      ctx.fillStyle = color(palette, it.color);
      ctx.fillRect(it.x, it.y, it.w, it.h);
      continue;
    }
    drawSprite(ctx, it.id, it.x, it.y, palette, manifest);
  }
}

/**
 * Рисует спрайт по пикселям. `tint` перекрашивает символы: строка — символ `h` (корпус судна), объект — символ → цвет
 * (кузов машины: y/z/q). Остальные символы — по палитре манифеста.
 */
export function drawSprite(ctx: Painter, id: string, x: number, y: number, palette: Palette, manifest: SpriteManifest, tint?: string | Readonly<Record<string, string>>): void {
  const sprite = manifest.sprites[id];
  if (!sprite) return;
  const tints: Readonly<Record<string, string>> = typeof tint === 'string' ? { h: tint } : (tint ?? {});
  sprite.rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const ch = row[dx]!;
      if (ch === '.') continue;
      ctx.fillStyle = color(palette, tints[ch] ?? manifest.palette[ch]!);
      ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  });
}
