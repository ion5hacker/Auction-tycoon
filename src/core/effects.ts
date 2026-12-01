/**
 * Единый сборщик бонусов. Перки, сотрудники, мебель, склады, филиалы, события, доска объявлений и коллекция описывают
 * эффекты в JSON как { stat, mod }; значение стата считается только здесь. `mod` — аддитивная доля
 * (-0.1 = −10%), множитель стата = 1 + сумма модов, но не меньше 0.
 */
import type { Effect, Stat } from '../schemas/common';
import { eventEffects } from './worldEvents/info';
import { branchEffects } from './branches/info';
import { warehouseEffects } from './warehouses/info';
import { perkEffects } from './perks/info';
import { furnitureEffects } from './office/info';
import { staffEffects } from './staff/effects';
import { boardEffects } from './sales/boardEffects';
import { collectionEffects } from './collection/info';
import type { GameState } from './state';

/** Где считаем стат: порт и/или страна. Эффект с областью действует только там; запрос без области берёт общие эффекты. */
export interface StatScope {
  port?: string;
  country?: string;
  /** Дилер, с которым идёт сделка. */
  dealer?: string;
  /** Машина подходит под сегодняшнее объявление этого дилера. */
  fitsNotice?: boolean;
  /** Модель и класс машины, о цене которой речь (тренды рынка). */
  model?: string;
  carClass?: string;
}

export function statMultiplier(effects: readonly Effect[], stat: Stat, scope: StatScope = {}): number {
  let sum = 0;
  for (const e of effects) {
    if (e.stat !== stat) continue;
    if ((e.port !== undefined && e.port !== scope.port) || (e.country !== undefined && e.country !== scope.country)) continue;
    if ((e.dealer !== undefined && e.dealer !== scope.dealer) || (e.notice && !scope.fitsNotice)) continue;
    if ((e.model !== undefined && e.model !== scope.model) || (e.carClass !== undefined && e.carClass !== scope.carClass)) continue;
    sum += e.mod;
  }
  return Math.max(0, 1 + sum);
}

/** Источник эффектов: по состоянию возвращает действующие эффекты (перки, штат, офис…). */
export type EffectSource = (state: GameState) => readonly Effect[];

/** Реестр источников: каждый читает свою часть GameState и свои JSON. Новый источник — строка здесь. */
export const effectSources: EffectSource[] = [staffEffects, furnitureEffects, perkEffects, eventEffects, warehouseEffects, branchEffects, boardEffects, collectionEffects];

/**
 * Собранные эффекты по состоянию. GameState неизменяем, поэтому одно состояние — один набор: смета маршрута,
 * справочник цен или продажа зовут `statMod` десятки раз подряд, а источники обходятся один раз.
 * Список источников запоминается вместе с набором: тест, подключивший временный источник, получит свежую сборку.
 */
const collected = new WeakMap<GameState, { sources: readonly EffectSource[]; effects: readonly Effect[] }>();

const sameSources = (sources: readonly EffectSource[]): boolean =>
  sources.length === effectSources.length && sources.every((s, i) => s === effectSources[i]);

/** Все действующие сейчас эффекты. */
export function collectEffects(state: GameState): readonly Effect[] {
  const hit = collected.get(state);
  if (hit && sameSources(hit.sources)) return hit.effects;
  const effects = effectSources.flatMap((source) => source(state));
  collected.set(state, { sources: [...effectSources], effects });
  return effects;
}

/** Множитель стата для текущего состояния: то, что системы применяют к базовому значению. */
export function statMod(state: GameState, stat: Stat, scope?: StatScope): number {
  return statMultiplier(collectEffects(state), stat, scope);
}
