import type { Effect } from '../schemas/common';

/**
 * Единый сборщик бонусов. Перки, сотрудники и мебель описывают эффекты
 * в JSON как { stat, mod }; значение стата считается только здесь.
 * Сейчас mod — аддитивная доля (-0.1 = −10%). Источники подключим в Этапе 2.
 */
export function statMultiplier(effects: readonly Effect[], stat: string): number {
  let sum = 0;
  for (const e of effects) if (e.stat === stat) sum += e.mod;
  return 1 + sum;
}

export function applyStat(base: number, effects: readonly Effect[], stat: string): number {
  return base * statMultiplier(effects, stat);
}
