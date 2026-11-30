import { auctions, balance, carById, cars, countryById, dealers } from '../../data';
import { hallClosed } from '../worldEvents/info';
import { generateLots } from '../lots/generate';
import { dayOf } from '../clock';
import { trustOf } from '../dealers/trust';
import { meetsRequires } from '../requires';
import { Rng } from '../rng';
import type { Dealer } from '../../schemas/dealers';
import type { Order } from '../sales/types';
import type { GameState } from '../state';

const cfg = () => balance.orders;
const dayMs = (): number => balance.dayLengthMinutes * 60_000;

/** Типовая цена класса: средняя базовая цена моделей × множитель оценки × `priceFactor`. */
export function orderPrice(carClass: string, minGrade: string): number {
  const models = cars.filter((m) => m.class === carClass);
  const avg = models.reduce((s, m) => s + m.basePrice, 0) / Math.max(1, models.length);
  return Math.round((avg * (balance.market.gradeMultiplier[minGrade] ?? 1) * cfg().priceFactor) / 1000) * 1000;
}

/** Дилер способен давать заказы: страна открыта, доверие не ниже порога. */
export function canOrder(state: GameState, dealer: Dealer): boolean {
  const country = countryById.get(dealer.countryId);
  return !!country && meetsRequires(state, country.requires) && trustOf(state, dealer.id) >= cfg().minTrust;
}

/** Есть ли вообще кто-то, кто даёт заказы: пока нет — тик состояние не трогает. */
export const anyoneOrders = (state: GameState): boolean => dealers.some((d) => canOrder(state, d));

/**
 * Новые заказы на игровой день `day`. Поток ГСЧ — от (сид, день): не зависит от частоты тиков.
 * Заказы дают дилеры открытых стран с доверием от `minTrust`; вкус — классы, которые страна берёт.
 */
export function newOrders(state: GameState, day: number): Order[] {
  const c = cfg();
  const rng = Rng.from(`${state.seed}:orders:${day}`);
  const made: Order[] = [];
  let open = state.orders.open.length;
  for (const dealer of dealers) {
    const country = countryById.get(dealer.countryId);
    const mine = state.orders.open.filter((o) => o.dealerId === dealer.id).length;
    // Бросок делаем для каждого дилера всегда: результат одного не сдвигает поток другого.
    const roll = rng.float();
    const classRoll = rng.float();
    const gradeRoll = rng.float();
    const daysRoll = rng.float();
    if (!country || !canOrder(state, dealer)) continue;
    if (mine >= c.maxOpenPerDealer || open >= c.maxOpen) continue;
    if (roll >= c.chancePerDay) {
      const lotOrder = newLotOrder(state, dealer, day, state.orders.nextId + made.length);
      if (lotOrder) {
        made.push(lotOrder);
        open++;
      }
      continue;
    }
    const classes = [...new Set(cars.filter((m) => (m.demand[country.id] ?? 0) > 0 && country.wantedClasses.includes(m.class)).map((m) => m.class))].sort();
    if (classes.length === 0) continue;
    const carClass = classes[Math.floor(classRoll * classes.length)]!;
    const minGrade = c.grades[Math.floor(gradeRoll * c.grades.length)]!;
    const days = c.deadlineDays.min + Math.floor(daysRoll * (c.deadlineDays.max - c.deadlineDays.min + 1));
    const now = state.clock.gameMs;
    made.push({
      id: `ord${state.orders.nextId + made.length}`,
      dealerId: dealer.id,
      carClass,
      minGrade,
      price: orderPrice(carClass, minGrade),
      createdAtMs: now,
      deadlineMs: (day + days) * dayMs(),
      kind: 'desc',
      lot: null,
      budget: 0,
      commission: 0,
      accepted: true,
      advance: 0,
      buyByMs: (day + days) * dayMs(),
    });
    open++;
  }
  return made;
}

/**
 * Заказ по номеру лота: дилер выбирает среди сегодняшних лотов залов тот, класс которого берёт его страна.
 * Поток ГСЧ отдельный (сид, день, дилер): заказы по описанию от него не зависят.
 */
function newLotOrder(state: GameState, dealer: Dealer, day: number, n: number): Order | null {
  const c = cfg().lot;
  const country = countryById.get(dealer.countryId);
  if (!country || !meetsRequires(state, c.requires)) return null;
  const rng = Rng.from(`${state.seed}:orders:lot:${day}:${dealer.id}`);
  if (rng.float() >= c.chancePerDay) return null;
  const pool = auctions
    .filter((h) => state.halls.joined.includes(h.id) && !hallClosed(state, h.id))
    .flatMap((h) => generateLots(h, day, state.seed))
    .filter((l) => {
      const m = carById.get(l.modelId);
      return !!m && country.wantedClasses.includes(m.class) && (m.demand[country.id] ?? 0) > 0;
    });
  if (pool.length === 0) return null;
  const lot = pool[Math.floor(rng.float() * pool.length)]!;
  const model = carById.get(lot.modelId)!;
  const end = (day + 1) * dayMs();
  return {
    id: `ord${n}`,
    dealerId: dealer.id,
    carClass: model.class,
    minGrade: lot.grade,
    price: 0,
    createdAtMs: state.clock.gameMs,
    deadlineMs: end + c.deliveryDays * dayMs(),
    kind: 'lot',
    lot: { id: lot.id, hallId: lot.hallId, number: lot.number, modelId: lot.modelId },
    budget: Math.round((lot.marketPrice * c.budgetFactor) / 1000) * 1000,
    commission: c.commission,
    accepted: false,
    advance: 0,
    buyByMs: end,
  };
}

export const today = (state: GameState): number => dayOf(state.clock.gameMs, dayMs());
