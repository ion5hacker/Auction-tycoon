import { balance, currencies } from '../../data';
import { dayOf } from '../clock';
import { nextRate } from '../fx/rates';
import { noop, type System } from './types';

export type FxAction = { type: 'fx.tick' };

const dayMs = (): number => balance.dayLengthMinutes * 60_000;

/**
 * Курсы валют: раз в игровой день каждая валюта делает шаг дрейфа к/от базового курса (офлайн-дни догоняются
 * по одному, поток ГСЧ — от сида, валюты и номера дня). Курс не фиксируется: торги и продажа берут «текущий».
 */
export const fxSystem: System<FxAction> = (state, action) => {
  if (action?.type !== 'fx.tick') return noop(state);
  const today = dayOf(state.clock.gameMs, dayMs());
  if (today <= state.fx.paidThroughDay) return noop(state);
  let rates = state.fx.rates;
  let prev = state.fx.prev;
  for (let day = state.fx.paidThroughDay + 1; day <= today; day++) {
    prev = rates;
    rates = Object.fromEntries(currencies.map((c) => [c.id, nextRate(state.seed, c, rates[c.id] ?? c.baseRate, day)]));
  }
  return { state: { ...state, fx: { rates, prev, paidThroughDay: today } }, events: [] };
};
