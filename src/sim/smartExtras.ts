import { auctions, balance, offices, staffRoleById } from '../data';
import { payrollPerDay } from '../core/staff/effects';
import { currentOffice } from '../core/office/info';
import { officeSeats } from '../core/office/info';
import { applyAction } from '../core/game';
import { gameDay } from '../core/day';
import { collectedModels } from '../core/collection/info';
import { keepBlock } from '../core/collection/keep';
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

/**
 * Штат для бота «руки прочь»: логист, закупщик в каждом своём зале с живыми торгами,
 * ещё агент или логист, когда машин больше, чем успевают нынешние; казначей, если есть долги. Нанимает, пока есть места и запас денег.
 */
export function hireCrew(s0: GameState): GameState {
  let s = s0;
  const count = (roleId: string) => s.staff.hired.filter((e) => e.roleId === roleId).length;
  const tryHire = (roleId: string): boolean => {
    const before = s;
    s = applyAction(s, { type: 'staff.hire', roleId }).state;
    return s !== before;
  };
  // Запас: найм сверх ядра — только если после него останется на 10 дней всех зарплат и аренды плюс деньги на закупки.
  const RUNWAY_DAYS = 10;
  const rich = (roleId = 'sales_agent') =>
    s.money - (staffRoleById.get(roleId)?.hireFee ?? 0) > RUNWAY_DAYS * (payrollPerDay(s) + currentOffice(s).rentPerDay + (staffRoleById.get(roleId)?.salaryPerDay ?? 0)) + 2_000_000;
  // Без логиста, закупщика и агента цикл не замкнётся: сначала по одному каждого.
  if (count('logistician') === 0) tryHire('logistician');
  const liveHalls = auctions.filter((h) => h.mode === 'live' && s.halls.joined.includes(h.id));
  const hasBuyer = (hallId: string) => s.staff.hired.some((e) => e.task?.kind === 'buy' && e.task.hallId === hallId);
  const hireBuyer = (hallId: string) => {
    if (hasBuyer(hallId) || !tryHire('buyer')) return false;
    const b = s.staff.hired.at(-1)!;
    if (b.task?.kind === 'buy') s = applyAction(s, { type: 'staff.task', employeeId: b.id, task: { ...b.task, hallId } }).state;
    return true;
  };
  if (liveHalls[0]) hireBuyer(liveHalls[0].id);
  if (count('sales_agent') === 0) tryHire('sales_agent');
  // Дальше — по мере денег и мест: юрист (открывает страны — с ним у закупщиков выше пределы), закупщики в остальные залы,
  // агенты и логисты — под поток машин. Агент продаёт и в странах без своего агента: «агент на каждую страну» только
  // проедал зарплаты; а место «под юриста» не пускало второго закупщика, пока на юриста не хватало денег (B3).
  if (count('lawyer') === 0 && rich('lawyer')) tryHire('lawyer');
  for (const h of liveHalls.slice(1)) if (!rich('buyer') || !hireBuyer(h.id)) break;
  const arrived = s.garage.filter((c) => c.status === 'arrived').length;
  if (rich() && arrived > 3 * count('sales_agent')) tryHire('sales_agent');
  const backlog = s.garage.filter((c) => c.status === 'in_garage').length + s.purchases.length;
  if (rich('logistician') && backlog > 4 * count('logistician')) tryHire('logistician');
  // Казначей — тоже с запасом: его взнос при деньгах впритык съедал завтрашние зарплаты, и команда разбегалась (B3).
  if (s.loans.items.length > 0 && count('treasurer') === 0 && rich('treasurer')) tryHire('treasurer');
  return s;
}

/** Прибыль в день за последние `days` игровых дней по журналу сделок (журнал короткий — оценка снизу). */
function recentProfitPerDay(s: GameState, days = 20): number {
  const since = (gameDay(s) - days) * balance.dayLengthMinutes * 60_000;
  return s.sales.journal.filter((d) => d.soldAtMs >= since).reduce((sum, d) => sum + d.profit, 0) / days;
}

/**
 * Переезд для бота «руки прочь»: места кончились, а после переезда остаётся на 10 дней зарплат и новой аренды плюс на закупки,
 * и прибыль команды за последние дни в полтора раза больше зарплат и новой аренды (иначе этаж за ¥8M разорял команду из двух закупщиков, B3).
 */
export function growOffice(s: GameState): GameState {
  const next = offices.find((o) => o.level === s.office.level + 1);
  if (!next) return s;
  // Ядру команды (логист, закупщик, агент) нужно 3 места: из офиса на 2 места переезжаем сразу, был бы запас на миллион.
  if (officeSeats(s) < 3) return s.money - next.upgradeCost > 1_000_000 ? applyAction(s, { type: 'office.upgrade' }).state : s;
  if (s.staff.hired.length < officeSeats(s)) return s;
  const upkeep = payrollPerDay(s) + next.rentPerDay;
  return s.money - next.upgradeCost > 10 * upkeep + 2_000_000 && recentProfitPerDay(s) > 1.5 * upkeep ? applyAction(s, { type: 'office.upgrade' }).state : s;
}
