import { furniture } from '../data';
import { applyAction } from '../core/game';
import { perkBlock } from '../core/systems/perks';
import { buyBlock } from '../core/systems/office';
import type { GameState } from '../core/state';
import type { SmartStrategy } from './smart';

/**
 * Очередь перков бота: сначала деньги с каждой сделки (цена продажи, сбор, фрахт), потом удобство (таймер, переговоры).
 * Перк, который ещё нельзя взять (нет предыдущего или очков), бот пропускает и берёт следующий доступный.
 */
const PERK_ORDER = ['sales_instinct', 'carrier_deal', 'loyal_client', 'charm', 'sales_master', 'bulk_freight', 'careful_loading', 'fast_route', 'quick_hands', 'container_pro', 'diplomat'];

/** Мебель, которая окупается на сделках: цена продажи, сбор, ремонт. Остальная (таймер, переговоры) боту ни к чему. */
const USEFUL_STATS = new Set(['salePrice', 'auctionFee', 'repairCost']);

/** Живой игрок тратит очки уровней и ставит мебель — бот тоже, иначе кривая уровней и перков не видна в симуляции. */
export function growPerks(s0: GameState, st: SmartStrategy): GameState {
  if (st.perks === false) return s0;
  let s = s0;
  for (let again = true; again; ) {
    again = false;
    const id = PERK_ORDER.find((p) => perkBlock(s, p) === null);
    if (id) {
      s = applyAction(s, { type: 'perk.buy', perkId: id }).state;
      again = true;
    }
  }
  for (const f of furniture) {
    if (!f.effects.some((e) => USEFUL_STATS.has(e.stat)) || buyBlock(s, f.id) || s.money < f.cost * 5 + st.cashTarget) continue;
    s = applyAction(s, { type: 'office.buy', furnitureId: f.id }).state;
  }
  return s;
}
