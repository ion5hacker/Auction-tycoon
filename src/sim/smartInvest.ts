import { auctions, branches, carriers, countries, warehouses } from '../data';
import { applyAction } from '../core/game';
import { meetsRequires } from '../core/requires';
import { cheapestFree } from './smartRoutes';
import type { GameState } from '../core/state';
import type { SmartStrategy } from './smart';
import { dayAt, gameDay } from '../core/day';

/** За сколько игровых дней покупка должна окупиться, чтобы бот её сделал. */
export const PAYBACK_DAYS = 60;

/** Сделок в день за всё время игры (по статистике). */
const dealsPerDay = (s: GameState): number => s.sales.stats.deals / Math.max(1, gameDay(s));

/** Доля сделок по странам по журналу последних сделок (пусто — равные доли по открытым). */
function countryShares(s: GameState): Map<string, number> {
  const open = countries.filter((c) => meetsRequires(s, c.requires));
  const out = new Map(open.map((c) => [c.id, 0]));
  for (const d of s.sales.journal) if (out.has(d.countryId)) out.set(d.countryId, out.get(d.countryId)! + 1);
  const total = [...out.values()].reduce((a, b) => a + b, 0);
  for (const [id, n] of out) out.set(id, total ? n / total : 1 / out.size);
  return out;
}

/** Сколько йен на одной машине экономит состояние `after` против `before` (смета перевозки, взвешенно по странам и залам). */
export function freightSaving(before: GameState, after: GameState): number {
  const halls = auctions.filter((h) => h.mode !== 'tender' && before.halls.joined.includes(h.id));
  let sum = 0;
  for (const [countryId, w] of countryShares(before)) {
    let diff = 0;
    for (const h of halls) diff += (cheapestFree(before, h.id, countryId)?.quote.total ?? 0) - (cheapestFree(after, h.id, countryId)?.quote.total ?? 0);
    sum += w * (diff / Math.max(1, halls.length));
  }
  return Math.max(0, sum);
}

/** Выручка по стране в день (по журналу) — основа оценки филиала. */
function revenuePerDay(s: GameState, countryId: string): number {
  const deals = s.sales.journal.filter((d) => d.countryId === countryId);
  if (!deals.length) return 0;
  const span = Math.max(1, gameDay(s) - dayAt(s.sales.journal.at(-1)!.soldAtMs));
  return deals.reduce((sum, d) => sum + d.salePrice, 0) / span;
}

/**
 * Инвестиции по расчёту окупаемости: склад в порту, своё судно, филиал покупаются, только если экономия за
 * `PAYBACK_DAYS` дней покрывает цену и содержание. Экономия — по сметам перевозки (склад, судно) и надбавке филиала к цене в его стране (из данных).
 */
export function invest(s0: GameState, st: SmartStrategy): GameState {
  if (!st.invest || s0.sales.stats.deals < 30) return s0;
  let s = s0;
  const perDay = dealsPerDay(s);
  const rich = (cost: number) => s.money >= cost * 2 + st.cashTarget;
  const worth = (savingPerDay: number, cost: number, rentPerDay: number) => savingPerDay * PAYBACK_DAYS >= cost + rentPerDay * PAYBACK_DAYS;

  for (const w of warehouses) {
    if (s.warehouses.owned.includes(w.id) || !meetsRequires(s, w.requires) || !rich(w.buyCost)) continue;
    const after = { ...s, warehouses: { ...s.warehouses, owned: [...s.warehouses.owned, w.id] } };
    if (worth(freightSaving(s, after) * perDay, w.buyCost, w.rentPerDay)) s = applyAction(s, { type: 'warehouse.buy', warehouseId: w.id }).state;
  }
  for (const c of carriers) {
    if (!c.own || s.fleet.owned.includes(c.id) || !meetsRequires(s, c.own.requires) || !rich(c.own.buyCost)) continue;
    const after = { ...s, fleet: { ...s.fleet, owned: [...s.fleet.owned, c.id] } };
    if (worth(freightSaving(s, after) * perDay, c.own.buyCost, c.own.upkeepPerDay)) s = applyAction(s, { type: 'fleet.buy', carrierId: c.id }).state;
  }
  for (const b of branches) {
    if (s.branches.owned.includes(b.id) || !meetsRequires(s, b.requires) || !rich(b.buyCost)) continue;
    const bonus = b.effects.filter((e) => e.stat === 'salePrice').reduce((sum, e) => sum + e.mod, 0);
    if (worth(revenuePerDay(s, b.countryId) * bonus, b.buyCost, b.rentPerDay)) s = applyAction(s, { type: 'branch.buy', branchId: b.id }).state;
  }
  return s;
}
