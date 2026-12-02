import type { Palette, SpriteManifest } from '../schemas/scene';
import type { Anim } from '../schemas/scene';
import { color, drawAnim, drawSprite, type Painter } from './draw';
import type { MapItem } from './mapLayout';

/** Заливка многоугольника построчно (чётность пересечений), контур — по пикселям рёбер. */
function fillPolygon(ctx: Painter, pts: readonly [number, number][], fill: string, edge: string, palette: Palette): void {
  const ys = pts.map((p) => p[1]);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  ctx.fillStyle = color(palette, fill);
  for (let y = top; y <= bottom; y++) {
    const xs: number[] = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!;
      const [xj, yj] = pts[j]!;
      if (yi > y + 0.5 !== yj > y + 0.5) xs.push(xi + ((y + 0.5 - yi) * (xj - xi)) / (yj - yi));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.round(xs[k]!);
      ctx.fillRect(x0, y, Math.max(1, Math.round(xs[k + 1]!) - x0), 1);
    }
  }
  for (let i = 0; i < pts.length; i++) line(ctx, pts[i]!, pts[(i + 1) % pts.length]!, edge, palette, 1);
}

/** Линия по пикселям (Брезенхэм); `every` > 1 — пунктир: рисуется каждый N-й пиксель. */
function line(ctx: Painter, a: readonly [number, number], b: readonly [number, number], colorName: string, palette: Palette, every: number): void {
  ctx.fillStyle = color(palette, colorName);
  let [x, y] = a;
  const dx = Math.abs(b[0] - x);
  const dy = -Math.abs(b[1] - y);
  const sx = x < b[0] ? 1 : -1;
  const sy = y < b[1] ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; ; n++) {
    if (n % every === 0) ctx.fillRect(x, y, 1, 1);
    if (x === b[0] && y === b[1]) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/** Рисует карту в логических пикселях; масштаб делает CSS целым числом раз. `ms` — время для анимаций (суда на волнах). */
export function drawMap(ctx: Painter, items: readonly MapItem[], palette: Palette, manifest: SpriteManifest, size: readonly [number, number], ms = 0, table: Readonly<Record<string, Anim>> = {}): void {
  ctx.clearRect(0, 0, size[0], size[1]);
  for (const it of items) {
    if (it.kind === 'rect') {
      ctx.fillStyle = color(palette, it.color);
      ctx.fillRect(it.x, it.y, it.w, it.h);
    } else if (it.kind === 'polygon') fillPolygon(ctx, it.points, it.fill, it.edge, palette);
    else if (it.kind === 'line') line(ctx, it.from, it.to, it.color, palette, 3);
    else if (it.kind === 'anim') drawAnim(ctx, it, ms, palette, manifest, table);
    else drawSprite(ctx, it.id, it.x, it.y, palette, manifest, it.tint);
  }
}
