import { balance } from '../../data';
import type { GameState } from '../state';

const cfg = balance.trust;
export type TrustLevel = (typeof cfg.levels)[number];

/** Доверие дилера (0 — не знаком). */
export const trustOf = (state: GameState, dealerId: string): number => state.trust[dealerId] ?? 0;

/** Номер уровня доверия (с 0) по значению. */
export function trustLevelIndex(trust: number): number {
  let idx = 0;
  cfg.levels.forEach((l, i) => {
    if (trust >= l.min) idx = i;
  });
  return idx;
}

/** Параметры уровня доверия дилера: бюджет, первое предложение, скорость оплаты. */
export const trustLevel = (state: GameState, dealerId: string): TrustLevel => cfg.levels[trustLevelIndex(trustOf(state, dealerId))]!;

/** Доверие после удачной сделки (не выше максимума). */
export const trustAfterSale = (trust: number): number => Math.min(cfg.max, trust + cfg.gainPerSale);

/** Через сколько игровых минут дилер заплатит: его задержка × множитель уровня доверия. */
export const payDelayMs = (state: GameState, dealerId: string, baseMinutes: number): number =>
  Math.round(baseMinutes * trustLevel(state, dealerId).payDelayMult * 60_000);

/** Доверие после штрафа (не ниже нуля). */
export const trustAfterPenalty = (trust: number, loss: number): number => Math.max(0, trust - loss);
