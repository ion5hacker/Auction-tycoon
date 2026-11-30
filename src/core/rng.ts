/**
 * Сидируемый ГСЧ (mulberry32). Состояние — одно число, лежит в GameState,
 * поэтому сохраняется и воспроизводится. Math.random() в core/ запрещён.
 */
export type RngState = number;

export function seedToState(seed: number | string): RngState {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Следующее число в [0, 1) и новое состояние. */
export function nextFloat(state: RngState): [number, RngState] {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

/** Целое в [min, max] включительно. */
export function nextInt(state: RngState, min: number, max: number): [number, RngState] {
  const [f, s] = nextFloat(state);
  return [min + Math.floor(f * (max - min + 1)), s];
}

export function pick<T>(state: RngState, items: readonly T[]): [T, RngState] {
  if (items.length === 0) throw new Error('pick: empty list');
  const [i, s] = nextInt(state, 0, items.length - 1);
  return [items[i] as T, s];
}

/** Удобная изменяемая обёртка для локальных циклов (генерация лотов и т.п.). */
export class Rng {
  constructor(public state: RngState) {}
  static from(seed: number | string): Rng {
    return new Rng(seedToState(seed));
  }
  float(): number {
    const [v, s] = nextFloat(this.state);
    this.state = s;
    return v;
  }
  int(min: number, max: number): number {
    const [v, s] = nextInt(this.state, min, max);
    this.state = s;
    return v;
  }
  pick<T>(items: readonly T[]): T {
    const [v, s] = pick(this.state, items);
    this.state = s;
    return v;
  }
}
