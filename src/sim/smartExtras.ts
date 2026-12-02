import { balance } from '../data';
import { applyAction } from '../core/game';
import { gameDay } from '../core/day';
import { collectedModels, keepBlock } from '../core/collection/info';
import { repairBlock, repairQuote, upgradedLot } from '../core/repair/quote';
import type { Car } from '../core/logistics/types';
import type { GameState } from '../core/state';
import { bestDestination, type SmartStrategy } from './smart';
import { PAYBACK_DAYS } from './smartInvest';

/**
 * Цена дня простоя машины: деньги в ней не оборачиваются. Бот с ~4 сделками в день и маржой ~10% на машину за цикл
 * в неделю зарабатывает около 3% её цены в день — столько стоит задержка на ремонт.
 */
const IDLE_SHARE_PER_DAY = 0.03;
const idleCost = (car: Car, ms: number): number => car.cost * IDLE_SHARE_PER_DAY * (ms / (balance.dayLengthMinutes * 60_000));

/** Подготовка на складе: ожидаемая выручка после неё растёт больше, чем стоят подготовка и день простоя (с запасом наличных). */
function prepareWorth(s: GameState, car: Car, st: SmartStrategy): boolean {
  const q = repairQuote(s, car, 'grade');
  if (!q || repairBlock(s, car, 'grade') || s.money < q.cost + st.cashTarget / 3) return false;
  const before = bestDestination(s, car.lot, st);
  const after = bestDestination(s, upgradedLot(car.lot), st);
  return !!before && !!after && after.value - after.quote.total - (before.value - before.quote.total) > q.cost + idleCost(car, q.ms);
}

/** Ремонт повреждения после прибытия: потеря выручки от повреждения больше цены ремонта. */
function fixWorth(s: GameState, car: Car, st: SmartStrategy): boolean {
  const q = repairQuote(s, car, 'damage');
  if (!q || repairBlock(s, car, 'damage')) return false;
  const d = bestDestination(s, car.lot, st);
  return !!d && d.value * car.damage > q.cost + idleCost(car, q.ms);
}

/** Ремонт и подготовка по расчёту выгоды; машины в ремонте бот не отправляет и не продаёт, пока ремонт не кончится. */
export function repairCars(s0: GameState, st: SmartStrategy): GameState {
  if (!st.repair) return s0;
  let s = s0;
  for (const car of s0.garage) {
    const cur = s.garage.find((c) => c.id === car.id);
    if (!cur) continue;
    if (cur.status === 'in_garage' && prepareWorth(s, cur, st)) s = applyAction(s, { type: 'repair.start', carId: cur.id, kind: 'grade' }).state;
    else if (cur.status === 'arrived' && fixWorth(s, cur, st)) s = applyAction(s, { type: 'repair.start', carId: cur.id, kind: 'damage' }).state;
  }
  return s;
}

/** Выручка в день за последние сделки журнала (для оценки бонуса коллекции к цене продажи). */
function revenuePerDay(s: GameState): number {
  const j = s.sales.journal;
  if (j.length < 10) return 0;
  const span = Math.max(1, gameDay(s) - Math.floor(j.at(-1)!.soldAtMs / (balance.dayLengthMinutes * 60_000)));
  return j.reduce((sum, d) => sum + d.salePrice, 0) / span;
}

/**
 * Коллекция: прибывшую машину новой модели бот оставляет себе, если прибавка к цене продаж за `PAYBACK_DAYS` дней
 * больше выручки, от которой он отказывается (ожидаемая цена этой машины), и денег с запасом.
 */
export function collectCars(s0: GameState, st: SmartStrategy): GameState {
  if (!st.collect) return s0;
  let s = s0;
  const per = balance.collection.perModel.filter((e) => e.stat === 'salePrice').reduce((n, e) => n + e.mod, 0);
  for (const car of s0.garage) {
    const have = collectedModels(s);
    if (have.length >= balance.collection.maxModels || have.includes(car.lot.modelId) || keepBlock(s, car) || s.money < st.cashTarget) continue;
    const d = bestDestination(s, car.lot, st);
    if (d && revenuePerDay(s) * per * PAYBACK_DAYS > d.value) s = applyAction(s, { type: 'collection.keep', carId: car.id }).state;
  }
  return s;
}
