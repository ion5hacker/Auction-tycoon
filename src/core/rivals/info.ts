import { balance, rivals } from '../../data';
import type { Rival, RivalStat, RivalsState } from '../../schemas/rivals';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';

/** Соперники уже встречаются на торгах (ранг и прочие условия из `balance.rivals.requires`). */
export const rivalsOpen = (state: GameState): boolean => meetsRequires(state, balance.rivals.requires);

/** Пустой счёт: кошелёк — стартовый из данных. */
export const freshStat = (r: Rival): RivalStat => ({ wins: 0, spent: 0, taken: 0, beaten: 0, budget: r.budget.start });

/** Счёт соперника; ещё не встречался — пустой со стартовым кошельком. */
export function rivalStat(state: Pick<GameState, 'rivals'>, r: Rival): RivalStat {
  return state.rivals.stats[r.id] ?? freshStat(r);
}

/**
 * Модели, на которые охотятся соперники: игрок выиграл их не меньше `minWins` раз среди последних побед.
 * Порядок — по убыванию числа побед, при равенстве — какая выиграна последней.
 */
export function huntedModels(rv: Pick<RivalsState, 'recent'>): string[] {
  const { minWins } = balance.rivals.hunt;
  const count = new Map<string, number>();
  rv.recent.forEach((m) => count.set(m, (count.get(m) ?? 0) + 1));
  const last = (m: string) => rv.recent.lastIndexOf(m);
  return [...count.entries()].filter(([, n]) => n >= minWins).sort((a, b) => b[1] - a[1] || last(b[0]) - last(a[0])).map(([m]) => m);
}

/** Рейтинг: открытые соперники по убыванию выигрышей (при равенстве — трат), со счётом. */
export function rivalRating(state: GameState): { rival: Rival; stat: RivalStat }[] {
  return rivals.map((rival) => ({ rival, stat: rivalStat(state, rival) })).sort((a, b) => b.stat.wins - a.stat.wins || b.stat.spent - a.stat.spent);
}
