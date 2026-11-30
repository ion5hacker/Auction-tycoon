import type { Effect, Stat } from '../schemas/common';
import { eventEffects } from './worldEvents/info';
import { warehouseEffects } from './warehouses/info';
import { perkEffects } from './perks/info';
import { furnitureEffects } from './office/info';
import { staffEffects } from './staff/effects';
import type { GameState } from './state';

/**
 * Единый сборщик бонусов. Перки, сотрудники и мебель описывают эффекты в JSON как
 * { stat, mod }; значение стата считается только здесь. `mod` — аддитивная доля
 * (-0.1 = −10%), множитель стата = 1 + сумма модов, но не меньше 0.
 */
export function statMultiplier(effects: readonly Effect[], stat: Stat, port?: string): number {
  let sum = 0;
  // Эффект с портом действует только при запросе для этого порта; запрос без порта берёт общие эффекты.
  for (const e of effects) if (e.stat === stat && (e.port === undefined || e.port === port)) sum += e.mod;
  return Math.max(0, 1 + sum);
}

export function applyStat(base: number, effects: readonly Effect[], stat: Stat, port?: string): number {
  return base * statMultiplier(effects, stat, port);
}

/** Источник эффектов: по состоянию возвращает действующие эффекты (перки, штат, офис…). */
export type EffectSource = (state: GameState) => readonly Effect[];

/**
 * Реестр источников. Сотрудники, перки и офис (Этап 2) добавляют сюда свой сборщик, читающий
 * свою часть GameState и свои JSON. Пока источников нет — все множители равны 1.
 */
export const effectSources: EffectSource[] = [staffEffects, furnitureEffects, perkEffects, eventEffects, warehouseEffects];

/** Все действующие сейчас эффекты. */
export function collectEffects(state: GameState): Effect[] {
  return effectSources.flatMap((source) => source(state));
}

/** Множитель стата для текущего состояния: то, что системы применяют к базовому значению. */
export function statMod(state: GameState, stat: Stat, port?: string): number {
  return statMultiplier(collectEffects(state), stat, port);
}
