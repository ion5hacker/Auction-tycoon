import { balance, currencies, currencyById } from '../../data';
import type { Currency } from '../../schemas/currencies';
import { Rng } from '../rng';
import type { GameState } from '../state';

/** Текущий курс валюты (иен за единицу); неизвестная валюта — 1. */
export const rateOf = (state: GameState, code: string): number => state.fx.rates[code] ?? currencyById.get(code)?.baseRate ?? 1;

/** Базовый курс валюты. */
export const baseRateOf = (code: string): number => currencyById.get(code)?.baseRate ?? 1;

/** Шаг цены торга в валюте, единицы валюты. */
export const askStepOf = (code: string): number => currencyById.get(code)?.askStep ?? 1000;

/** Местная сумма → иены по курсу «сейчас». */
export const toYen = (state: GameState, code: string, local: number): number => Math.round(local * rateOf(state, code));

/** Курс завтра: дрейф с возвратом к базе. Поток ГСЧ — от (сид, валюта, день): не зависит от частоты тиков и офлайн-догона. */
export function nextRate(seed: string, c: Currency, rate: number, day: number): number {
  if (c.volatility === 0) return c.baseRate;
  const rng = Rng.from(`${seed}:fx:${c.id}:${day}`);
  // Бокс–Мюллер: нормальная величина из двух равномерных.
  const z = Math.sqrt(-2 * Math.log(1 - rng.float())) * Math.cos(2 * Math.PI * rng.float());
  const logBase = Math.log(c.baseRate);
  let log = Math.log(rate);
  log += balance.fx.reversion * (logBase - log) + c.volatility * z;
  const lo = logBase + Math.log(1 - balance.fx.maxDeviation);
  const hi = logBase + Math.log(1 + balance.fx.maxDeviation);
  return Math.exp(Math.min(hi, Math.max(lo, log)));
}

/** Отклонение курса от базового в процентах как доля: 0.05 — на 5% выше базового. */
export const deviation = (state: GameState, code: string): number => rateOf(state, code) / baseRateOf(code) - 1;

/** Тренд за последний день: +1 вырос, −1 упал, 0 без изменений. */
export const trend = (state: GameState, code: string): -1 | 0 | 1 => Math.sign(rateOf(state, code) - (state.fx.prev[code] ?? rateOf(state, code))) as -1 | 0 | 1;

export const allCurrencies = currencies;
