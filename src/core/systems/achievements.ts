import { achievements } from '../../data';
import type { AchievementsState, DealRecord } from '../../schemas/achievements';
import { isMet, legacyGoals } from '../achievements/progress';
import type { GameEvent } from '../events';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type AchievementAction = { type: 'achievement.events'; events: readonly GameEvent[] };

/**
 * Достижения и статистика. Роутер раздаёт сюда события после прогрессии: продажа обновляет рекорды
 * (лучшая сделка, самая дорогая ошибка, проданные модели и страны — по записи в журнале продаж), затем все невыполненные
 * цели сверяются с состоянием. Выполнена последняя цель наследия — `legacy.completed` (финальная сцена).
 */
export const achievementsSystem: System<AchievementAction> = (state, action) => {
  if (action?.type !== 'achievement.events' || action.events.length === 0) return noop(state);
  let ach = state.achievements;
  for (const e of action.events) if (e.type === 'car.sold') ach = withSale(state, ach, e.carId);
  const s = ach === state.achievements ? state : { ...state, achievements: ach };
  const fresh = achievements.filter((a) => !ach.done.includes(a.id) && isMet(s, a));
  const events: GameEvent[] = fresh.map((a) => ({ type: 'achievement.unlocked', achievementId: a.id }));
  if (fresh.length > 0) ach = { ...ach, done: [...ach.done, ...fresh.map((a) => a.id)] };
  if (!ach.legacyDone && legacyGoals().every((a) => ach.done.includes(a.id))) {
    ach = { ...ach, legacyDone: true };
    events.push({ type: 'legacy.completed' });
  }
  return ach === state.achievements ? noop(state) : { state: { ...state, achievements: ach }, events };
};

/** Рекорды после продажи: сделка ищется в журнале (продажа только что записана туда). */
function withSale(state: GameState, ach: AchievementsState, carId: string): AchievementsState {
  const deal = state.sales.journal.find((d) => d.carId === carId);
  if (!deal) return ach;
  const rec: DealRecord = { carId, modelId: deal.modelId, countryId: deal.countryId, profit: deal.profit };
  const add = (list: string[], x: string) => (list.includes(x) ? list : [...list, x]);
  return {
    ...ach,
    best: !ach.best || rec.profit > ach.best.profit ? rec : ach.best,
    worst: rec.profit < 0 && (!ach.worst || rec.profit < ach.worst.profit) ? rec : ach.worst,
    models: add(ach.models, deal.modelId),
    countries: add(ach.countries, deal.countryId),
  };
}
