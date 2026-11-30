import { ranks } from '../../data';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';

/** Ранг по условиям из `ranks.json`: идём вверх, пока выполняются условия следующего. Не ниже текущего; не выше последнего. */
export function rankFor(state: GameState): number {
  let rank = state.rank;
  for (let next = ranks[rank]; next && meetsRequires(state, next.requires); next = ranks[rank]) rank = next.rank;
  return rank;
}
