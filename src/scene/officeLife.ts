import type { WalkFrame } from './walk';

/**
 * Офис оживает (D1): сотрудник иногда встаёт, идёт к купленной мебели, стоит там и возвращается за стол.
 * Только отрисовка: поза — чистая функция от времени анимации `ms` и id сотрудника, GameState не трогается.
 */

/** Прогулки сотрудника: зерно (id) и места у мебели, куда можно сходить. */
export interface Walk {
  seed: string;
  spots: readonly (readonly [number, number])[];
}

export const LIFE = {
  /** Цикл сотрудника — от 40 до 60 с (по id), в цикле не больше одной прогулки. */
  periodMinMs: 40_000,
  periodMaxMs: 60_000,
  /** Доля циклов с прогулкой: «иногда». */
  chance: 0.5,
  /** Раньше этого от начала цикла не встаёт: в нулевом кадре (и при «меньше движения») все за столами. */
  startMinMs: 2_000,
  /** Скорость, пикселей сцены в секунду. */
  speed: 16,
  /** Сколько стоит у мебели. */
  stayMs: 2_500,
  /** Смена кадра шага; он же шаг таймера сцены, пока кто-то может пойти. */
  stepMs: 150,
} as const;

/** FNV-1a → [0, 1): детерминированное «случайное» от строки (без RNG игры: сейв не участвует). */
function unit(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  // Перемешивание (murmur3 fmix): без него ключи, различающиеся последним символом, дают близкие старшие биты.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

export interface Pose {
  x: number;
  y: number;
  /** `null` — сидит за столом (исходный спрайт). */
  frame: WalkFrame | null;
}

/** Точка на пути «от стола вверх до линии мебели, потом вдоль стены», пройдя `d` пикселей. */
function along(home: readonly [number, number], spot: readonly [number, number], d: number): [number, number] {
  const up = Math.abs(home[1] - spot[1]);
  if (d <= up) return [home[0], home[1] - Math.sign(home[1] - spot[1]) * d];
  const side = d - up;
  return [home[0] + Math.sign(spot[0] - home[0]) * side, spot[1]];
}

/** Где сотрудник со стола `home` в момент `ms` и каким кадром его рисовать. */
export function poseAt(home: readonly [number, number], walk: Walk, ms: number): Pose {
  const seated: Pose = { x: home[0], y: home[1], frame: null };
  if (walk.spots.length === 0 || ms <= 0) return seated;
  const period = Math.round(LIFE.periodMinMs + unit(walk.seed) * (LIFE.periodMaxMs - LIFE.periodMinMs));
  const cycle = Math.floor(ms / period);
  const key = `${walk.seed}#${cycle}`;
  if (unit(key) >= LIFE.chance) return seated;
  const spot = walk.spots[Math.floor(unit(`${key}:spot`) * walk.spots.length)]!;
  const len = Math.abs(home[1] - spot[1]) + Math.abs(home[0] - spot[0]);
  const walkMs = (len / LIFE.speed) * 1000;
  const trip = 2 * walkMs + LIFE.stayMs;
  const slack = period - trip - LIFE.startMinMs;
  if (slack < 0) return seated;
  const tau = ms - cycle * period - (LIFE.startMinMs + unit(`${key}:start`) * slack);
  if (tau < 0 || tau >= trip) return seated;
  if (tau >= walkMs && tau < walkMs + LIFE.stayMs) return { x: spot[0], y: spot[1], frame: 'stand' };
  const d = tau < walkMs ? (tau / walkMs) * len : len - ((tau - walkMs - LIFE.stayMs) / walkMs) * len;
  const [x, y] = along(home, spot, Math.round(d));
  return { x, y, frame: Math.floor(tau / LIFE.stepMs) % 2 === 0 ? 'walk0' : 'walk1' };
}
