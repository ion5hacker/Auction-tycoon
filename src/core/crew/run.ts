import { auctionById, balance, carById, staffRoleById } from '../../data';
import type { BuyTask, CrewWork, Employee, SellTask } from '../../schemas/staff';
import { availableMoney, costParamsFor, maxAffordablePrice } from '../bidding/cost';
import { gameDay } from '../day';
import { askStepOf, rateOf } from '../fx/rates';
import { generateLots, isAuctionDay } from '../lots/generate';
import { gradeAtLeast } from '../orders/match';
import { roundDown } from '../round';
import { workingStaff } from '../staff/effects';
import { storageBilling, storageDue, storageRate } from '../storage/info';
import { packContainers, waitingCars } from './containers';
import type { GameState } from '../state';
import type { Lot } from '../lots/types';
import { hallClosed } from '../worldEvents/info';
import type { GameAction } from '../router';
import { bestDealer, bestDestination, worthInsuring } from './value';
import { unchargedUpkeep, upkeepPerDay } from '../finance/upkeep';
import { contractFor } from '../contracts/info';

/** Применить действие к текущему состоянию (передаёт game.ts: системы друг друга не вызывают). */
type Run = (action: GameAction) => void;
type Get = () => GameState;

/** Сколько дел сотрудник может сделать за день: `work.perDay` + прибавка за уровни выше первого. */
export function workPerDay(e: Employee): number {
  const w = staffRoleById.get(e.roleId)?.work;
  return w ? w.perDay + (w.perDayPerLevel ?? 0) * (e.level - 1) : 0;
}

/** Сколько дел у сотрудника осталось на сегодня. */
export const workLeft = (state: GameState, e: Employee): number =>
  Math.max(0, workPerDay(e) - (state.crew.day === gameDay(state) ? (state.crew.done[e.id] ?? 0) : 0));

/**
 * Штат работает сам: на каждом тике каждый работающий сотрудник с `work` делает свои дела, пока не исчерпал дневной лимит.
 * Порядок: казначей гасит кредиты (до трат), логист оплачивает и отправляет, агенты продают, закупщики ставят поручения
 * (до того, как биддеры начнут торги в tickAll). Дело засчитывается, только если действие что-то изменило.
 */
export function runCrew(get: Get, run: Run): void {
  const order = ['treasury', 'ship', 'sell', 'buy'] as const;
  for (const kind of order) {
    for (const e of workingStaff(get()).filter((x) => staffRoleById.get(x.roleId)?.work?.kind === kind)) {
      if (workLeft(get(), e) <= 0) continue; // дела на сегодня кончились: смету лотов и маршрутов не считаем зря
      const did = (action: GameAction): boolean => {
        const before = get();
        if (workLeft(before, e) <= 0) return false;
        run(action);
        if (get() === before) return false;
        run({ type: 'crew.did', employeeId: e.id });
        const w = workOf(before, action);
        if (w) run({ type: 'crew.done', employeeId: e.id, ...w });
        return true;
      };
      if (kind === 'treasury') repayDue(get, did);
      else if (kind === 'ship') shipCars(get, did);
      else if (kind === 'sell' && e.task?.kind === 'sell') sellCars(get, run, e, e.task);
      else if (kind === 'buy' && e.task?.kind === 'buy') buyLots(get, did, e, e.task);
    }
  }
}

/** Что за дело сделал штат этим действием (для итогов дня и ленты); неполный контейнер ушёл — машины уже засчитаны. */
function workOf(s: GameState, action: GameAction): { work: CrewWork; modelId?: string } | null {
  const garageModel = (carId: string) => s.garage.find((c) => c.id === carId)?.lot.modelId;
  switch (action.type) {
    case 'bidder.place':
      return { work: 'order', modelId: action.lot.modelId };
    case 'pay.purchase':
      return { work: 'pay', modelId: s.purchases.find((p) => p.lot.id === action.lotId)?.lot.modelId };
    case 'ship.dispatch':
    case 'container.load':
      return { work: 'ship', modelId: garageModel(action.carId) };
    case 'loan.repay':
      return { work: 'repay' };
    default:
      return null;
  }
}

/** Казначей: кредит, срок которого настал (или прошёл), гасится всеми деньгами, какие есть. */
function repayDue(get: Get, did: (a: GameAction) => boolean): void {
  const step = balance.loans.step;
  for (const loan of [...get().loans.items].filter((l) => l.dueDay <= gameDay(get())).sort((a, b) => a.dueDay - b.dueDay)) {
    const money = get().money;
    const amount = money >= loan.principal ? loan.principal : roundDown(money, step);
    if (amount > 0) did({ type: 'loan.repay', loanId: loan.id, amount });
  }
}

/** Сколько нужно на доставку машин, ждущих на складе (по смете в лучшую страну), с набежавшим хранением. */
export function freightReserve(state: GameState): number {
  return state.garage.filter((c) => c.status === 'in_garage').reduce((sum, c) => sum + (bestDestination(state, c.lot)?.quote.total ?? 0) + storageDue(state, c), 0);
}

/**
 * Логист: сначала отправляет машины со склада в самую выгодную страну (страхует, если риск выше премии) — это ближе всего
 * к выручке; дольше всех стоящие — первыми (их хранение дороже); потом оплачивает выигранное, но только если после оплаты
 * останется на доставку и хранение и её, и ждущих на складе. Контейнеры — до ро-ро (crew/containers.ts).
 */
function shipCars(get: Get, did: (a: GameAction) => boolean): void {
  packContainers(get, did);
  for (const car of waitingCars(get())) {
    const s = get();
    const d = bestDestination(s, car.lot);
    if (!d || d.value <= d.quote.total || s.money < d.quote.total + storageDue(s, car)) continue;
    did({ type: 'ship.dispatch', carId: car.id, countryId: d.countryId, portId: d.route.portId, carrierId: d.route.carrierId, insured: worthInsuring(s, d.route.carrierId) });
  }
  for (const p of [...get().purchases]) {
    const s = get();
    const own = bestDestination(s, p.lot)?.quote.total ?? 0;
    if (s.money - p.cost >= freightReserve(s) + own) did({ type: 'pay.purchase', lotId: p.lot.id });
  }
}

/**
 * Агент: машину под принятый крупный контракт сдаёт клиенту; остальные прибывшие показывает лучшему дилеру страны (бюджет × доверие × любимый класс) — сначала в своей стране,
 * свободными делами — в странах, где своего агента нет; просит сверх предложения (`crew.askMarkup`,
 * но не ниже порога) все раунды и соглашается, если выручка не ниже затрат на машину × (1 + `minMargin`). Ниже —
 * оставляет предложение истекать (машина ждёт следующего дня). Когда хранение уже платное, порог ниже на день хранения:
 * ждать ещё день стоит столько же. Одна машина — одно дело.
 */
function sellCars(get: Get, run: Run, e: Employee, task: SellTask): void {
  // Своя страна — первой; потом страны, где своего агента нет (машина там иначе ждала бы игрока).
  const covered = new Set(get().staff.hired.flatMap((x) => (x.task?.kind === 'sell' && x.id !== e.id ? [x.task.countryId] : [])));
  const mine = (c: { shipment: { countryId: string } | null }) => c.shipment?.countryId === task.countryId;
  const queue = get().garage.filter((c) => c.status === 'arrived' && c.shipment && (mine(c) || !covered.has(c.shipment.countryId)));
  for (const car of [...queue.filter(mine), ...queue.filter((c) => !mine(c))]) {
    const countryId = car.shipment!.countryId;
    const s0 = get();
    if (workLeft(s0, e) <= 0) return;
    if (car.seized || car.repair || s0.sales.offers[car.id]) continue;
    // Под принятый крупный контракт машину сдают клиенту (дороже рынка), а не дилеру; клиент не принял — продаём как обычно.
    const contract = contractFor(s0, car);
    if (contract) {
      run({ type: 'contract.deliver', contractId: contract.id, carId: car.id });
      if (!get().garage.some((c) => c.id === car.id)) {
        run({ type: 'crew.did', employeeId: e.id });
        run({ type: 'crew.done', employeeId: e.id, work: 'sell', modelId: car.lot.modelId });
        continue;
      }
    }
    const dealer = bestDealer(s0, countryId, car.lot.modelId);
    if (!dealer) continue;
    run({ type: 'sale.open', carId: car.id, dealerId: dealer.id });
    if (!get().sales.offers[car.id]) continue;
    run({ type: 'crew.did', employeeId: e.id });
    // Порог в валюте торга: затраты на машину × (1 + маржа). Просьба никогда не ниже порога — иначе дилер согласится в убыток.
    const spent = car.cost + (car.shipment?.fee ?? 0);
    const meter = storageBilling(s0, car) ? storageRate(s0, car) : 0;
    const floorLocal = (cur: string) => (spent * (1 + task.minMargin) - meter) / rateOf(get(), cur);
    for (let o = get().sales.offers[car.id]; o && o.roundsLeft > 0; o = get().sales.offers[car.id]) {
      const step = askStepOf(o.currency);
      run({ type: 'sale.ask', carId: car.id, price: Math.ceil(Math.max(o.offer * balance.crew.askMarkup, floorLocal(o.currency)) / step) * step });
    }
    const o = get().sales.offers[car.id];
    if (o && o.offer >= floorLocal(o.currency)) run({ type: 'sale.accept', carId: car.id });
    // Продано (дилер согласился на просьбу или агент принял предложение): машины на складе больше нет.
    if (!get().garage.some((c) => c.id === car.id)) run({ type: 'crew.done', employeeId: e.id, work: 'sell', modelId: car.lot.modelId });
  }
}

/**
 * Закупщик: лоты сегодняшних торгов своего зала по правилу (класс, оценка не ниже, предел), поручение с пределом =
 * ожидаемая выручка × (1 − маржа) − доставка, пересчитанные в ставку со сборами, и не выше предела правила и свободных денег
 * (за вычетом доставки и завтрашних расходов: зарплат, аренды, процентов).
 * Лоты, где предел ниже нижней границы обычных покупателей (`bidding.limitShare.min` × рыночная цена), не берутся —
 * их не выиграть; остальные — по запасу предела против ожидаемой цены торгов.
 */
function buyLots(get: Get, did: (a: GameAction) => boolean, e: Employee, task: BuyTask): void {
  const s = get();
  const hall = auctionById.get(task.hallId);
  const day = gameDay(s);
  if (!hall || hall.mode !== 'live' || !s.halls.joined.includes(hall.id) || !isAuctionDay(hall, day) || hallClosed(s, hall.id)) return;
  const costs = costParamsFor(hall, s);
  const share = balance.bidding.limitShare;
  // Запас: доставка ждущих и неоплаченных машин, ещё не списанные и завтрашние зарплаты, аренда, содержание, проценты —
  // иначе штат уволится за неуплату (crew работает в тике раньше списаний).
  const reserve = freightReserve(s) + s.purchases.reduce((sum, p) => sum + (bestDestination(s, p.lot)?.quote.total ?? 0), 0) + unchargedUpkeep(s) + upkeepPerDay(s).charged;
  const busy = (id: string) => Boolean(s.bidding.results[id]) || s.bidding.sessions.some((x) => x.lot.id === id) || s.bidder.orders.some((o) => o.lot.id === id);
  /** Предел поручения на лот в состоянии `st` (null — лот не взять): ожидаемая выручка за вычетом маржи и доставки. */
  const quote = (st: GameState, lot: Lot): { limit: number; edge: number } | null => {
    const d = bestDestination(st, lot);
    if (!d) return null;
    const want = maxAffordablePrice(d.value * (1 - task.margin) - d.quote.total, costs);
    // Свободные деньги минус доставка: ждущих на складе, ещё не оплаченных и этой машины.
    const cash = availableMoney(st) - reserve - d.quote.total;
    const limit = roundDown(Math.min(want, task.maxPrice, maxAffordablePrice(cash, costs)), hall.bidStep);
    // Предел ниже того, что дают обычные покупатели зала, — лот не выиграть: дело на него не тратится.
    const hammer = lot.marketPrice * (share.min + share.max) / 2;
    return limit >= lot.startPrice && limit >= lot.marketPrice * share.min ? { limit, edge: limit / hammer } : null;
  };
  const picks = generateLots(hall, day, s.seed)
    .filter((lot) => !busy(lot.id) && (task.classes.length === 0 || task.classes.includes(carById.get(lot.modelId)?.class ?? '')) && gradeAtLeast(lot.grade, task.minGrade))
    .flatMap((lot) => {
      const q = quote(s, lot);
      return q ? [{ lot, edge: q.edge }] : [];
    })
    .sort((a, b) => b.edge - a.edge);
  for (const { lot } of picks) {
    if (workLeft(get(), e) <= 0) return;
    // Предел — заново: прошлое поручение могло добрать партию крупного контракта, и этот лот уже не стоит его цены.
    const q = quote(get(), lot);
    if (q) did({ type: 'bidder.place', lot, limit: q.limit });
  }
}
