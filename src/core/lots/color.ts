import { balance } from '../../data';
import type { Balance } from '../../schemas/balance';
import { Rng } from '../rng';
import type { Lot } from './types';

export type BodyColor = Balance['lots']['bodyColors'][number];

/**
 * Цвет кузова лота: по весам из `balance.lots.bodyColors`, детерминированно от id лота (свой ГСЧ от строки,
 * общий ГСЧ игры не трогается). В сейве не хранится — тот же лот всегда того же цвета.
 */
export function bodyColorOf(lot: Pick<Lot, 'id'>): BodyColor {
  const colors = balance.lots.bodyColors;
  return colors[Rng.from(`${lot.id}:color`).weighted(colors.map((c) => c.weight))]!;
}
