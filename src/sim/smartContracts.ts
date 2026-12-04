import { balance, carById, countryById } from '../data';
import { acceptBlock, activeContracts, countryOf, fitsContract, templateOf } from '../core/contracts/info';
import { applyAction } from '../core/game';
import { carAgeYears } from '../core/market/age';
import { gradeAtLeast } from '../core/orders/match';
import { localValue } from '../core/sales/pricing';
import type { Lot } from '../core/lots/types';
import type { GameState } from '../core/state';
import type { SmartStrategy } from './smart';

/** Лот подходит под контракт по листу (класс, оценка, возраст) — без страны: она решается отправкой. */
const lotFits = (lot: Lot, templateId: string): boolean => {
  const t = templateOf({ templateId });
  const model = carById.get(lot.modelId);
  return !!t && !!model && t.classes.includes(model.class) && gradeAtLeast(lot.grade, t.minGrade) && (t.maxAgeYears === undefined || carAgeYears(lot.year) <= t.maxAgeYears);
};

/**
 * Куда везти лот ради контракта и сколько он там даст: цена страны клиента по листу × (1 + надбавка) × (1 + бонус)
 * — бонус платится от выплаченного, поэтому он часть цены машины. Только пока партия не набрана: машины в пути
 * и на складе, уже идущие под контракт, вычитаются. null — ни один контракт этот лот не берёт.
 */
export function contractDestination(s: GameState, lot: Lot, st: SmartStrategy): { countryId: string; value: number } | null {
  if (st.contracts === false) return null;
  let best: { countryId: string; value: number } | null = null;
  for (const c of activeContracts(s)) {
    const t = templateOf(c);
    const countryId = t && countryOf(t);
    const country = countryId ? countryById.get(countryId) : undefined;
    const model = carById.get(lot.modelId);
    if (!t || !country || !model || !lotFits(lot, c.templateId)) continue;
    const pending = s.garage.filter((car) => car.lot.id !== lot.id && lotFits(car.lot, c.templateId) && (car.status === 'in_garage' || car.shipment?.countryId === countryId)).length;
    if (c.delivered + pending >= t.count) continue;
    const value = localValue(lot, model, country, lot.grade) * (1 + balance.contracts.premium) * (1 + balance.contracts.bonusShare) * st.resaleShare;
    if (!best || value > best.value) best = { countryId: country.id, value };
  }
  return best;
}

/** Контракты бота: принимает предложение, когда залог — малая доля денег; сдаёт прибывшие подходящие машины. */
export function manageContracts(s0: GameState, st: SmartStrategy): GameState {
  if (st.contracts === false) return s0;
  let s = s0;
  for (const c of s.contracts.list) {
    const t = templateOf(c);
    if (!c.accepted && t && acceptBlock(s, c.id) === null && s.money >= t.deposit * 3 + st.cashTarget) s = applyAction(s, { type: 'contract.accept', contractId: c.id }).state;
  }
  for (const c of activeContracts(s)) {
    for (const car of s.garage.filter((x) => fitsContract(x, c))) {
      const cur = s.contracts.list.find((x) => x.id === c.id);
      if (!cur) break;
      s = applyAction(s, { type: 'contract.deliver', contractId: c.id, carId: car.id }).state;
    }
  }
  return s;
}
