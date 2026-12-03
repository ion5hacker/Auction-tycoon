import type { SpriteManifest } from '../schemas/scene';

/** Цвет ног у кадров ходьбы (символ палитры манифеста: тёмно-синие брюки). */
const LEGS = 'N';

/** Кадры фигурки сотрудника: стоит (ноги вместе), шаг (ноги врозь), шаг (ноги скрещены). */
export const WALK_FRAMES = ['stand', 'walk0', 'walk1'] as const;
export type WalkFrame = (typeof WALK_FRAMES)[number];

/** Нижний ряд кадра: ноги на позициях от центра ширины `w`. */
function legs(w: number, frame: WalkFrame): string {
  const c = Math.floor(w / 2);
  const at: Record<WalkFrame, number[]> = { stand: [c - 2, c + 1], walk0: [c - 3, c + 2], walk1: [c - 1, c] };
  return Array.from({ length: w }, (_, i) => (at[frame].includes(i) ? LEGS : '.')).join('');
}

/** Id спрайта кадра: `worker_bidder` → `worker_bidder_walk0`. */
export const walkSpriteId = (id: string, frame: WalkFrame): string => `${id}_${frame}`;

/**
 * Добавляет к манифесту кадры ходьбы всех фигурок `worker_*`, нарисованные кодом: сидячая фигурка (низ закрыт столом),
 * у которой нижний ряд заменён ногами. Размер кадра тот же; исходные спрайты не меняются.
 */
export function withWalkFrames(m: SpriteManifest): SpriteManifest {
  const sprites = { ...m.sprites };
  for (const [id, s] of Object.entries(m.sprites)) {
    if (!id.startsWith('worker_') || s.rows.length < 3) continue;
    const w = s.rows[0]!.length;
    for (const f of WALK_FRAMES) sprites[walkSpriteId(id, f)] = { rows: [...s.rows.slice(0, -1), legs(w, f)] };
  }
  return { ...m, sprites };
}
