import { tips } from '../../data';
import type { Tip } from '../../schemas/tips';
import { gameDay } from '../day';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { GameState } from '../state';

/** Советы, уместные сейчас: их условие `requires` выполнено (о контейнере — не раньше, чем контейнеры открыты). */
export const availableTips = (state: GameState): Tip[] => tips.filter((t) => !t.requires || meetsRequires(state, t.requires));

/** Порядок советов в круге `cycle`: перестановка номеров пула, сидируемая от мира и круга (Фишер — Йейтс). */
function shuffled(seed: string, cycle: number, size: number): number[] {
  const rng = Rng.from(`${seed}:tips:${cycle}`);
  const order = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/**
 * Совет дня Гэна: один на игровой день. Советы идут кругами: за круг из N дней (N — сколько советов уместно) каждый
 * показывается по разу в перетасованном порядке; на стыке кругов вчерашний не повторяется. Выбор сидируемый от мира
 * и дня, поэтому за день совет не меняется, а сейв ничего не хранит. Когда пул растёт (новый ранг открыл советы), круги
 * пересчитываются с новым N — в этот день совет может повториться: цена того, что сейв ничего не помнит. null — нечего.
 */
export function tipOfDay(state: GameState, day: number = gameDay(state)): Tip | null {
  const pool = availableTips(state);
  const n = pool.length;
  if (n === 0) return null;
  const cycle = Math.floor(day / n);
  const order = shuffled(state.seed, cycle, n);
  if (n > 1 && cycle > 0 && order[0] === shuffled(state.seed, cycle - 1, n)[n - 1]) [order[0], order[1]] = [order[1]!, order[0]!];
  return pool[order[day % n]!]!;
}
