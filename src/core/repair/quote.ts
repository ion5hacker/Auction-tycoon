import { containerOf } from '../containers/info';
import { balance } from '../../data';
import { DAY_MS } from '../day';
import { statMod } from '../effects';
import type { Car, CarRepair } from '../logistics/types';
import type { Lot } from '../lots/types';
import { gradeAtLeast } from '../orders/match';
import type { GameState } from '../state';

export type RepairKind = CarRepair['kind'];
export type RepairBlock = 'busy' | 'grade' | 'intact' | 'place' | 'funds';

export interface RepairQuote {
  cost: number;
  ms: number;
  /** Подготовка: оценка по листу после неё. */
  grade?: string;
}

const order = (): readonly string[] => balance.lots.gradeOrder;

/** Оценка на шаг лучше (левее в gradeOrder). */
const stepUp = (grade: string): string => order()[order().indexOf(grade) - 1] ?? grade;

/** Лот после подготовки: заявленная и истинная оценки на шаг выше, рыночная цена — по множителю истинной оценки. */
export function upgradedLot(lot: Lot): Lot {
  const gm = balance.market.gradeMultiplier;
  const trueGrade = stepUp(lot.hidden.trueGrade);
  const marketPrice = Math.round((lot.marketPrice * gm[trueGrade]!) / gm[lot.hidden.trueGrade]!);
  return { ...lot, grade: stepUp(lot.grade), marketPrice, hidden: { ...lot.hidden, trueGrade } };
}

/**
 * Смета ремонта; null — такой ремонт этой машине не нужен или невозможен. Подготовка поднимает видимую и истинную
 * оценку на шаг (это ремонт, а не подделка листа), рыночная цена растёт по множителю оценки; механик и инструменты
 * дешевле и быстрее (`repairCost`, `repairTime`).
 */
export function repairQuote(state: GameState, car: Car, kind: RepairKind): RepairQuote | null {
  const cfg = balance.repair;
  const costMod = statMod(state, 'repairCost');
  const timeMod = statMod(state, 'repairTime');
  if (kind === 'damage') {
    if (car.damage <= 0) return null;
    return { cost: Math.round(car.cost * car.damage * cfg.damage.costShare * costMod), ms: Math.round(cfg.damage.days * DAY_MS * timeMod) };
  }
  const { grade } = car.lot;
  if (!gradeAtLeast(grade, cfg.grade.minGrade) || gradeAtLeast(grade, cfg.grade.maxGrade)) return null;
  const after = upgradedLot(car.lot);
  const cost = Math.round(((after.marketPrice - car.lot.marketPrice) * cfg.grade.costShare + cfg.grade.flat) * costMod);
  return { cost, ms: Math.round(cfg.grade.days * DAY_MS * timeMod), grade: after.grade };
}

/** Почему ремонт нельзя начать (null — можно). Подготовка — на складе в Японии, ремонт повреждения — после прибытия. */
export function repairBlock(state: GameState, car: Car, kind: RepairKind): RepairBlock | null {
  if (car.repair || state.sales.offers[car.id] || car.seized || containerOf(state, car.id)) return 'busy';
  if (kind === 'grade' ? car.status !== 'in_garage' : car.status !== 'arrived') return 'place';
  const q = repairQuote(state, car, kind);
  if (!q) return kind === 'grade' ? 'grade' : 'intact';
  if (state.money < q.cost) return 'funds';
  return null;
}
