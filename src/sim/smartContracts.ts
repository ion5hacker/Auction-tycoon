import { acceptBlock, activeContracts, contractDestination, fitsContract, templateOf } from '../core/contracts/info';
import { applyAction } from '../core/game';
import type { Lot } from '../core/lots/types';
import type { GameState } from '../core/state';
import type { SmartStrategy } from './smart';

/** Куда везти лот ради контракта (core/contracts/info.ts) с запасом бота `resaleShare`; выключено — null. */
export function contractDestinationFor(s: GameState, lot: Lot, st: SmartStrategy): { countryId: string; value: number } | null {
  if (st.contracts === false) return null;
  const d = contractDestination(s, lot);
  return d && { countryId: d.countryId, value: d.value * st.resaleShare };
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
