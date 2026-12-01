import { balance, countryById, dealers } from '../../data';
import type { Effect } from '../../schemas/common';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';

/**
 * Надбавка доски объявлений: у каждого дилера открытой страны есть объявление на сегодня, и за подходящую под него машину
 * он платит больше (`balance.board.premium`). Подходит ли машина — решает тот, кто считает цену (область `fitsNotice`).
 * Отдельно от board.ts: тот зовёт statMod, а этот — источник эффектов для него (без цикла).
 */
export function boardEffects(state: GameState): Effect[] {
  const premium = balance.board.premium;
  if (premium === 0) return [];
  return dealers
    .filter((d) => {
      const c = countryById.get(d.countryId);
      return !!c && meetsRequires(state, c.requires);
    })
    .map((d) => ({ stat: 'salePrice', mod: premium, dealer: d.id, notice: true }));
}
