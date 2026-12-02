import type { SpriteManifest } from '../schemas/scene';
import type { Defect } from '../core/lots/types';
import { sceneData } from './assets';

/** Спрайт машины сбоку по классу; нет спрайта класса — седан (заглушка), а нет и его — 'missing'. */
export function carSpriteId(carClass: string, manifest: SpriteManifest): string {
  for (const id of [`car_${carClass}`, 'car_sedan']) if (id in manifest.sprites) return id;
  return 'missing';
}

/** Рамка машины на спрайте: непрозрачные пиксели (колёса тоже). */
export function spriteBox(rows: readonly string[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '.') continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  });
  return x1 < 0 ? { x0: 0, y0: 0, x1: 0, y1: 0 } : { x0, y0, x1, y1 };
}

export interface DefectMark {
  /** Спрайт накладки `defect_<тип>` (тип — первая буква кода). */
  id: string;
  /** Левый верхний угол накладки на холсте машины. */
  x: number;
  y: number;
  code: string;
  zone: string;
}

/**
 * Накладки дефектов: центр накладки (квадрат `defect_<тип>`) — в точке зоны (`carZones` в scene.json, доли рамки машины).
 * Несколько дефектов одной зоны (и правый борт поверх левого) сдвигаются вправо на размер накладки, не выходя за холст.
 */
export function defectMarks(defects: readonly Defect[], rows: readonly string[], manifest: SpriteManifest, zones = sceneData.carZones): DefectMark[] {
  const box = spriteBox(rows);
  const width = rows[0]?.length ?? 0;
  const used = new Map<string, number>();
  const marks: DefectMark[] = [];
  for (const d of defects) {
    const at = zones[d.zone];
    const id = `defect_${d.code[0]}`;
    if (!at || !(id in manifest.sprites)) continue;
    const cx = Math.round(box.x0 + at[0] * (box.x1 - box.x0));
    const cy = Math.round(box.y0 + at[1] * (box.y1 - box.y0));
    const key = `${cx},${cy}`;
    const n = used.get(key) ?? 0;
    used.set(key, n + 1);
    const size = manifest.sprites[id]!.rows.length;
    const half = Math.floor(size / 2);
    marks.push({ id, x: Math.max(0, Math.min(width - size, cx - half + n * size)), y: Math.max(0, Math.min(rows.length - size, cy - half)), code: d.code, zone: d.zone });
  }
  return marks;
}
