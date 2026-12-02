import type { Anim, Palette, SpriteManifest } from '../schemas/scene';
import { frameAt } from './anim';
import type { SceneItem } from './layout';

/** Анимированный элемент сцены или карты: кадр выбирается по времени `ms` при отрисовке. */
export interface AnimItem {
  kind: 'anim';
  anim: string;
  x: number;
  y: number;
  tint?: string;
}

/** Минимум от CanvasRenderingContext2D, нужный отрисовке (в тестах подменяется записью вызовов). */
export interface Painter {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
}

/** Цвет по имени темы; `#rrggbb` — фиксированный цвет арта, тема его не меняет. */
export const color = (palette: Palette, name: string): string => (name.startsWith('#') ? name : (palette[name] ?? palette.ink ?? '#000000'));

/** Кадр анимации в момент `ms`; неизвестная анимация не рисуется. */
export function drawAnim(ctx: Painter, it: AnimItem, ms: number, palette: Palette, manifest: SpriteManifest, table: Readonly<Record<string, Anim>>): void {
  const anim = table[it.anim];
  if (!anim) return;
  const f = frameAt(anim, ms);
  drawSprite(ctx, f.id, it.x + f.dx, it.y + f.dy, palette, manifest, it.tint);
}

/**
 * Рисует сцену в логических пикселях (1 пиксель = 1 fillRect); масштаб делает CSS целым числом раз.
 * `ms` — время для анимированных элементов (0 — первый кадр).
 */
export function drawScene(ctx: Painter, items: readonly SceneItem[], palette: Palette, manifest: SpriteManifest, size: readonly [number, number], ms = 0, table: Readonly<Record<string, Anim>> = {}): void {
  ctx.clearRect(0, 0, size[0], size[1]);
  for (const it of items) {
    if (it.kind === 'rect') {
      ctx.fillStyle = color(palette, it.color);
      ctx.fillRect(it.x, it.y, it.w, it.h);
      continue;
    }
    if (it.kind === 'anim') drawAnim(ctx, it, ms, palette, manifest, table);
    else drawSprite(ctx, it.id, it.x, it.y, palette, manifest);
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
