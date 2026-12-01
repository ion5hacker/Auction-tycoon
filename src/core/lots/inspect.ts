import { balance } from '../../data';
import { statMod } from '../effects';
import { Rng } from '../rng';
import { hasStaff } from '../staff/effects';
import type { GameState } from '../state';
import type { Fraud, Lot } from './types';

/** Отчёт инспектора по лоту: null — инспектора нет; `clean` — подвоха не нашёл (что не гарантия); иначе — что заподозрил. */
export type InspectorReport = null | { kind: 'clean' } | { kind: 'suspect'; fraud: Fraud };

/**
 * Проверка инспектора до торгов. Замечает подвох с шансом `fraud.inspectorChance` × эффект `fraudDetection` (черта «зоркий»).
 * Бросок детерминирован по (сид, лот): повторный просмотр листа не даёт «перебросить» результат. Ложных тревог нет.
 */
export function inspectorReport(state: GameState, lot: Lot): InspectorReport {
  if (!hasStaff(state, 'inspector')) return null;
  const fraud = lot.hidden.fraud;
  if (!fraud) return { kind: 'clean' };
  const chance = Math.min(1, balance.fraud.inspectorChance * statMod(state, 'fraudDetection'));
  return Rng.from(`${state.seed}:${lot.id}:inspect`).float() < chance ? { kind: 'suspect', fraud } : { kind: 'clean' };
}
