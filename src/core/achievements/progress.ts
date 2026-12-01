import { achievements } from '../../data';
import type { Achievement, GoalKind } from '../../schemas/achievements';
import { collectedModels } from '../collection/info';
import type { GameState } from '../state';

/** Текущее значение показателя цели (см. GOAL_KINDS в schemas/achievements.ts). */
export function goalValue(state: GameState, kind: GoalKind): number {
  switch (kind) {
    case 'deals': return state.sales.stats.deals;
    case 'profit': return state.sales.stats.profit;
    case 'bestDeal': return state.achievements.best?.profit ?? 0;
    case 'models': return state.achievements.models.length;
    case 'countries': return state.achievements.countries.length;
    case 'collection': return collectedModels(state).length;
    case 'rank': return state.rank;
    case 'rivalsBeaten': return Object.values(state.rivals.stats).reduce((n, s) => n + s.beaten, 0);
    case 'halls': return state.halls.joined.length;
    case 'staff': return state.staff.hired.length;
  }
}

/** Прогресс цели 0–1 (для полоски в UI). */
export const goalShare = (state: GameState, a: Achievement): number => Math.max(0, Math.min(1, goalValue(state, a.goal.kind) / a.goal.target));

export const isMet = (state: GameState, a: Achievement): boolean => goalValue(state, a.goal.kind) >= a.goal.target;

/** Цели наследия Гэна (большие цели империи). */
export const legacyGoals = (): Achievement[] => achievements.filter((a) => a.legacy);
