import { balance } from '../data';
import type { OwnedState } from '../schemas/common';
import { dayStartMs, gameDay } from './day';
import type { GameEvent } from './events';
import { book } from './ledger';
import type { GameState } from './state';
import type { SystemResult } from './systems/types';

/**
 * Собственность с ежедневным содержанием: свои склады, суда и филиалы. Учёт у всех одинаковый, поэтому он здесь,
 * а системы только проверяют условия и называют свои события. Не система: событий других систем не слушает.
 * В книге учёта всё это идёт статьёй «офис» (отдельной статьи пока нет).
 */
export type OwnedKey = 'warehouses' | 'fleet' | 'branches';

const withOwned = (state: GameState, key: OwnedKey, owned: OwnedState): GameState => ({ ...state, [key]: owned });

/** Покупка за `cost`. Первая покупка открывает учёт содержания: платить — со следующего игрового дня. */
export function buyOwned(state: GameState, key: OwnedKey, id: string, cost: number): GameState {
  const cur = state[key];
  const paidThroughDay = cur.owned.length === 0 ? gameDay(state) : cur.paidThroughDay;
  return book(withOwned(state, key, { owned: [...cur.owned, id], paidThroughDay }), 'office', -cost, id);
}

/** Продажа: возвращается доля цены покупки (`balance.office.refundShare`). */
export function sellOwned(state: GameState, key: OwnedKey, id: string, buyCost: number): { state: GameState; refund: number } {
  const refund = Math.round(buyCost * balance.office.refundShare);
  const cur = state[key];
  return { state: book(withOwned(state, key, { ...cur, owned: cur.owned.filter((x) => x !== id) }), 'office', refund, id), refund };
}

/**
 * Содержание в начале каждого игрового дня после оплаченного (в том числе за офлайн-дни); бесплатное пропускается.
 * Не хватило денег — объект теряется (`lost` называет событие). Нечего содержать или день уже оплачен — то же состояние.
 */
export function payUpkeep(state: GameState, key: OwnedKey, upkeepOf: (id: string) => number, lost: (id: string) => GameEvent): SystemResult {
  const today = gameDay(state);
  if (state[key].owned.length === 0 || today <= state[key].paidThroughDay) return { state, events: [] };
  let s = state;
  const events: GameEvent[] = [];
  for (let day = state[key].paidThroughDay + 1; day <= today; day++) {
    for (const id of s[key].owned) {
      const cost = upkeepOf(id);
      if (cost === 0) continue;
      if (s.money >= cost) {
        s = book(s, 'office', -cost, id, dayStartMs(day));
        events.push({ type: 'money.changed', delta: -cost });
      } else {
        s = withOwned(s, key, { ...s[key], owned: s[key].owned.filter((x) => x !== id) });
        events.push(lost(id));
      }
    }
  }
  return { state: withOwned(s, key, { ...s[key], paidThroughDay: today }), events };
}

/** Сколько содержание всего купленного стоит в день. */
export const upkeepPerDay = (state: GameState, key: OwnedKey, upkeepOf: (id: string) => number): number =>
  state[key].owned.reduce((sum, id) => sum + upkeepOf(id), 0);
