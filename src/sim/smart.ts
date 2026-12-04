import { auctions, balance, banks, offices, carById, carrierById, countries, countryById, dealers, staffRoleById } from '../data';
import { availableMoney, costParamsFor, maxAffordablePrice } from '../core/bidding/cost';
import { applyAction, type GameAction } from '../core/game';
import { generateLots, isAuctionDay } from '../core/lots/generate';
import { localValue } from '../core/sales/pricing';
import { saturationAhead } from '../core/market/saturation';
import { inspectorReport } from '../core/lots/inspect';
import { statMod } from '../core/effects';
import { askStepOf } from '../core/fx/rates';
import { cheapestRoute, type Quote, type Route } from '../core/logistics/quote';
import { cheapestFree, shipFullContainers } from './smartRoutes';
import { invest } from './smartInvest';
import { collectCars, growOffice, hireCrew, repairCars } from './smartExtras';
import { growPerks } from './smartPerks';
import { contractDestinationFor, manageContracts } from './smartContracts';
import { countryAccepts } from '../core/market/age';
import { meetsRequires } from '../core/requires';
import { bankRoom, totalDebt } from '../core/loans/info';
import { advance, tradeLot, type Strategy } from './bot';
import type { Lot } from '../core/lots/types';
import type { GameState } from '../core/state';
import type { Country } from '../schemas/countries';
import type { AuctionHall } from '../schemas/auctions';
import { dayStartMs, gameDay } from '../core/day';
import { freightReserve } from '../core/crew/run';
import { upkeepPerDay } from '../core/finance/upkeep';

/** «Умный» бот: к базовой стратегии добавляет решения следующих этапов игры (всё включается флагами — для сравнения). */
export interface SmartStrategy extends Strategy {
  /** Нанимать юриста и открывать страны; продавать туда, где выгоднее. */
  expand: boolean;
  /** Вступать в новые залы и торговать в них. */
  halls: boolean;
  /** Переезжать в офис получше, когда денег с запасом (даёт ранг 5, новые страны). */
  office: boolean;
  /** Участвовать в тендерном зале (закрытые заявки по пределу бота). */
  tenders: boolean;
  /** Склады, своё судно, филиалы — по расчёту окупаемости. */
  invest: boolean;
  /** Брать кредиты под покупки и гасить, когда деньги есть. */
  borrow: boolean;
  /** Сколько наличных бот хочет иметь перед закупкой (его цель для кредита). */
  cashTarget: number;
  /** Нанимать инспектора и не брать лоты, где он заподозрил подвох. */
  inspector: boolean;
  /** Страховать груз, когда ожидаемая потеря от повреждения больше премии. */
  insure: boolean;
  /** Готовить машины на складе и чинить повреждения, когда выгода больше цены ремонта (smartExtras.ts). */
  repair: boolean;
  /** Оставлять машины новых моделей в коллекции, когда бонус к цене окупает отказ от продажи. */
  collect: boolean;
  /** Класть машины в контейнер, когда он набирается сразу и за машину дешевле ро-ро (smartRoutes.ts). */
  containers: boolean;
  /** С ранга 3 бот сам не покупает, не отправляет и не продаёт — нанимает штат, который делает это сам (smartExtras.ts). */
  handsOff?: boolean;
  /** Тратить очки уровней на перки и ставить полезную мебель (smartPerks.ts); по умолчанию — да. */
  perks?: boolean;
  /** Брать крупные контракты и везти под них машины (smartContracts.ts); по умолчанию — да. */
  contracts?: boolean;
}

export const SMART_STRATEGY: SmartStrategy = { margin: 0.1, maxLotsPerDay: 6, askMarkup: 1.05, resaleShare: 0.93, expand: true, halls: true, office: true, tenders: true, invest: true, borrow: true, cashTarget: 3_000_000, inspector: true, insure: true, repair: true, collect: true, containers: true };

const apply = (s: GameState, a: GameAction): GameState => applyAction(s, a).state;

// ---------- мир: куда возить и сколько заплатят ----------

const openCountries = (s: GameState, st: SmartStrategy): Country[] =>
  st.expand ? countries.filter((c) => meetsRequires(s, c.requires)) : [countryById.get('russia')!];

/** Потолок цены в стране: самый богатый дилер (бюджет — максимум за одну машину). */
const topBudget = (countryId: string): number => Math.max(...dealers.filter((d) => d.countryId === countryId).map((d) => d.budget), 0);

export interface Destination {
  country: Country;
  route: Route;
  quote: Quote;
  /** Ожидаемая выручка по заявленной оценке (с запасом `resaleShare`), не выше бюджета дилеров. */
  value: number;
}

/** Лучшая страна для лота: максимум (ожидаемая выручка − доставка) среди открытых и подходящих по возрасту. */
export function bestDestination(s: GameState, lot: Lot, st: SmartStrategy): Destination | null {
  const model = carById.get(lot.modelId)!;
  let best: Destination | null = null;
  for (const country of openCountries(s, st)) {
    if (!countryAccepts(country, lot.year)) continue;
    const r = cheapestFree(s, lot.hallId, country.id);
    if (!r) continue;
    const value = Math.min(localValue(lot, model, country, lot.grade) * saturationAhead(s, country.id, model.id) * st.resaleShare, topBudget(country.id));
    if (value <= 0) continue;
    if (!best || value - r.quote.total > best.value - best.quote.total) best = { country, route: r.route, quote: r.quote, value };
  }
  // Крупный контракт берёт лот дороже рынка (надбавка и бонус): туда, пока партия не набрана (smartContracts.ts).
  const k = contractDestinationFor(s, lot, st);
  const kr = k && cheapestFree(s, lot.hallId, k.countryId);
  if (k && kr && (!best || k.value - kr.quote.total > best.value - best.quote.total)) best = { country: countryById.get(k.countryId)!, route: kr.route, quote: kr.quote, value: k.value };
  return best;
}

export function smartLimit(s: GameState, hall: AuctionHall, lot: Lot, st: SmartStrategy): number {
  const d = bestDestination(s, lot, st);
  if (!d) return 0;
  const price = maxAffordablePrice(d.value * (1 - st.margin) - d.quote.total, costParamsFor(hall, s));
  const limit = Math.floor(price / hall.bidStep) * hall.bidStep;
  return limit >= lot.startPrice ? limit : 0;
}

// ---------- развитие: штат, залы, кредиты ----------

/** Инспектор окупается, если хоть иногда спасает от подвоха: бот нанимает его, как только можно и есть запас денег. */
function hireInspector(s: GameState, st: SmartStrategy): GameState {
  const role = staffRoleById.get('inspector')!;
  if (!st.inspector || s.staff.hired.some((e) => e.roleId === 'inspector')) return s;
  if (!meetsRequires(s, role.requires) || s.money < role.hireFee + 10 * role.salaryPerDay + st.cashTarget) return s;
  return apply(s, { type: 'staff.hire', roleId: 'inspector' });
}

/** Страховать ли: ожидаемая доля потери (риск перевозчика × эффекты × средний размер повреждения) больше ставки премии. */
export function worthInsuring(s: GameState, carrierId: string): boolean {
  const carrier = carrierById.get(carrierId);
  if (!carrier) return false;
  const { minShare, maxShare } = balance.logistics.damage;
  return Math.min(1, carrier.damageRisk * statMod(s, 'damageRisk')) * ((minShare + maxShare) / 2) > balance.insurance.rate;
}

function hireLawyer(s: GameState, st: SmartStrategy): GameState {
  const role = staffRoleById.get('lawyer')!;
  const closed = countries.some((c) => !meetsRequires(s, c.requires) && c.requires.staff?.includes('lawyer'));
  if (!st.expand || !closed || s.staff.hired.some((e) => e.roleId === 'lawyer')) return s;
  if (!meetsRequires(s, role.requires) || s.money < role.hireFee + 10 * role.salaryPerDay + st.cashTarget) return s;
  return apply(s, { type: 'staff.hire', roleId: 'lawyer' });
}

/** Вступает в зал, когда взнос — малая доля денег: окупается шире выбором лотов. */
function joinHalls(s0: GameState, st: SmartStrategy): GameState {
  let s = s0;
  if (!st.halls) return s;
  for (const h of auctions) {
    if (s.halls.joined.includes(h.id) || (h.mode === 'tender' && !st.tenders) || !meetsRequires(s, h.requires)) continue;
    if (s.money >= h.membershipFee * 3 + st.cashTarget) s = apply(s, { type: 'hall.join', hallId: h.id });
  }
  return s;
}

/** Переезд, когда после него остаётся запас: втрое дороже цены переезда (здание за ¥30M окупается только в эндгейме). */
function upgradeOffice(s: GameState, st: SmartStrategy): GameState {
  const next = offices.find((o) => o.level === s.office.level + 1);
  if (!st.office || !next || !meetsRequires(s, next.requires)) return s;
  return s.money >= next.upgradeCost * 3 + st.cashTarget ? apply(s, { type: 'office.upgrade' }) : s;
}

const step = balance.loans.step;

/**
 * Кредит: докупает наличные до цели (сначала дешёвый банк); погашает, когда денег больше цели.
 * Кредит, срок которого настал, гасится всеми деньгами, какие есть: просрочка приостанавливает аккредитацию.
 */
function manageLoans(s0: GameState, st: SmartStrategy, buyingToday: boolean): GameState {
  if (!st.borrow) return s0;
  let s = s0;
  for (const loan of [...s.loans.items].sort((a, b) => a.dueDay - b.dueDay)) {
    const due = loan.dueDay <= gameDay(s) + 1;
    const spare = due ? s.money : s.money - st.cashTarget;
    const amount = spare >= loan.principal ? loan.principal : Math.floor(spare / step) * step;
    if (amount > 0) s = apply(s, { type: 'loan.repay', loanId: loan.id, amount });
  }
  if (!buyingToday || s.loans.items.some((l) => l.dueDay <= gameDay(s))) return s;
  for (const bank of [...banks].sort((a, b) => a.interestPerDay - b.interestPerDay)) {
    const want = Math.floor((st.cashTarget - availableMoney(s)) / step) * step;
    const amount = Math.min(want, Math.floor(bankRoom(bank, s) / step) * step);
    if (amount > 0 && meetsRequires(s, bank.requires)) s = apply(s, { type: 'loan.take', bankId: bank.id, amount });
  }
  return s;
}

// ---------- торги, отправка, продажа ----------

/** Деньги на отправку: каждая машина в ожидании + будущая покупка, по самому дорогому открытому маршруту. */
function shipReserve(s: GameState, st: SmartStrategy, hallId: string): number {
  const waiting = s.purchases.length + s.garage.filter((c) => c.status === 'in_garage').length;
  const worst = Math.max(...openCountries(s, st).map((c) => cheapestRoute(s, hallId, c.id)?.quote.total ?? 0));
  return worst * (waiting + 1);
}

function buyDay(s0: GameState, day: number, st: SmartStrategy): GameState {
  let s = s0;
  const halls = auctions.filter((h) => h.mode !== 'tender' && s.halls.joined.includes(h.id) && isAuctionDay(h, day));
  const tenderHalls = auctions.filter((h) => h.mode === 'tender' && st.tenders && s.halls.joined.includes(h.id) && isAuctionDay(h, day));
  const picks = halls
    .flatMap((hall) => generateLots(hall, day, s.seed).map((lot) => ({ hall, lot, limit: smartLimit(s, hall, lot, st) })))
    .filter((c) => c.limit > 0 && inspectorReport(s, c.lot)?.kind !== 'suspect')
    .sort((a, b) => b.limit / b.lot.startPrice - a.limit / a.lot.startPrice)
    .slice(0, st.maxLotsPerDay);
  for (const { hall, lot, limit } of picks) {
    if (gameDay(s) !== day) break;
    const cap = Math.floor(maxAffordablePrice(availableMoney(s) - shipReserve(s, st, hall.id), costParamsFor(hall, s)) / hall.bidStep) * hall.bidStep;
    const capped = Math.min(limit, smartLimit(s, hall, lot, st), cap); // заново: прошлые покупки могли добрать партию контракта
    if (capped >= lot.startPrice) s = tradeLot(s, lot, hall, capped);
  }
  return placeTenders(s, tenderHalls, st);
}

/** Закрытые заявки: цена = предел бота (платится своя цена, итог в конце дня; деньги под заявку резервируются). */
function placeTenders(s0: GameState, halls: AuctionHall[], st: SmartStrategy): GameState {
  let s = s0;
  const picks = halls
    .flatMap((hall) => generateLots(hall, gameDay(s0), s0.seed).map((lot) => ({ hall, lot, limit: smartLimit(s0, hall, lot, st) })))
    .filter((c) => c.limit > 0)
    .sort((a, b) => b.limit / b.lot.startPrice - a.limit / a.lot.startPrice)
    .slice(0, balance.tender.maxBids);
  for (const { hall, lot, limit } of picks) {
    const cap = Math.floor(maxAffordablePrice(availableMoney(s) - shipReserve(s, st, hall.id), costParamsFor(hall, s)) / hall.bidStep) * hall.bidStep;
    const amount = Math.min(limit, cap);
    if (amount >= lot.startPrice) s = apply(s, { type: 'tender.bid', lot, hall, amount });
  }
  return s;
}

function sellCar(s0: GameState, carId: string, countryId: string, st: SmartStrategy): GameState {
  let s = s0;
  const dealer = dealers.filter((d) => d.countryId === countryId).sort((a, b) => b.budget - a.budget)[0];
  if (!dealer) return s;
  s = apply(s, { type: 'sale.open', carId, dealerId: dealer.id });
  for (let r = 0; r < balance.sales.rounds && s.sales.offers[carId]; r++) {
    const o = s.sales.offers[carId]!;
    const stepAsk = askStepOf(o.currency);
    s = apply(s, { type: 'sale.ask', carId, price: Math.ceil((o.offer * st.askMarkup) / stepAsk) * stepAsk });
  }
  return s.sales.offers[carId] ? apply(s, { type: 'sale.accept', carId }) : s;
}

export function manageSmart(s0: GameState, st: SmartStrategy): GameState {
  let s = s0;
  for (const p of s.purchases) s = apply(s, { type: 'pay.purchase', lotId: p.lot.id });
  s = manageContracts(collectCars(repairCars(s, st), st), st);
  if (st.containers)
    s = shipFullContainers(
      s,
      (x, car) => {
        const d = bestDestination(x, car.lot, st);
        return d ? { countryId: d.country.id, total: d.quote.total } : null;
      },
      apply,
    );
  for (const c of s.garage) {
    if (c.status !== 'in_garage') continue;
    const d = bestDestination(s, c.lot, st);
    if (d) s = apply(s, { type: 'ship.dispatch', carId: c.id, countryId: d.country.id, portId: d.route.portId, carrierId: d.route.carrierId, insured: st.insure && worthInsuring(s, d.route.carrierId) });
  }
  for (const c of s.garage) if (c.status === 'arrived' && c.shipment) s = sellCar(s, c.id, c.shipment.countryId, st);
  return s;
}

/** Один игровой день умного бота. */
export function playSmartDay(s0: GameState, day: number, st: SmartStrategy): GameState {
  if (st.handsOff && s0.rank >= 3) return playHandsOffDay(s0, day, st);
  let s = manageSmart(s0, st);
  s = growPerks(invest(upgradeOffice(hireInspector(hireLawyer(joinHalls(s, st), st), st), st), st), st);
  const buying = auctions.some((h) => s.halls.joined.includes(h.id) && (h.mode !== 'tender' || st.tenders) && isAuctionDay(h, day));
  s = manageLoans(s, st, buying);
  if (buying) s = buyDay(s, day, st);
  const end = dayStartMs(day + 1);
  while (s.clock.gameMs < end) {
    s = manageSmart(s, st);
    s = advance(s, Math.min(30_000, end - s.clock.gameMs));
  }
  return manageLoans(s, st, false);
}

/**
 * Купленные машины стоят на складе, а денег на их отправку нет (закупщики потратили всё, кредит уже взят): живой игрок
 * займёт ещё на фрахт — иначе машины так и не доедут до дилера, а долг дорастёт до банкротства. Бот делает так же.
 */
function rescueLoan(s0: GameState): GameState {
  let s = s0;
  let need = freightReserve(s) + upkeepPerDay(s).charged - s.money;
  for (const bank of [...banks].sort((a, b) => a.interestPerDay - b.interestPerDay)) {
    if (need <= 0) break;
    const amount = Math.min(Math.ceil(need / step) * step, Math.floor(bankRoom(bank, s) / step) * step);
    if (amount <= 0 || !meetsRequires(s, bank.requires)) continue;
    s = apply(s, { type: 'loan.take', bankId: bank.id, amount });
    need -= amount;
  }
  return s;
}

/** День бота «руки прочь»: залы, офис и найм штата; покупки, отправку, продажу и кредиты ведёт штат (tickAll → core/crew). */
function playHandsOffDay(s0: GameState, day: number, st: SmartStrategy): GameState {
  let s = manageContracts(growPerks(hireCrew(growOffice(joinHalls(s0, st))), st), st); // контракты принимает игрок, сдаёт агент
  // Кредит берёт сам бот (решение владельца), гасит — казначей; без денег на отправку штат встаёт.
  if (st.borrow && s.money < st.cashTarget && s.loans.items.length === 0) s = manageLoans(s, { ...st, cashTarget: 2_000_000 }, true);
  if (st.borrow) s = rescueLoan(s);
  const end = dayStartMs(day + 1);
  while (s.clock.gameMs < end) s = advance(s, Math.min(30_000, end - s.clock.gameMs));
  // Взятый ботом кредит бот и гасит (наступивший — всеми деньгами), даже если казначея нанять некуда.
  return st.borrow ? manageLoans(s, st, false) : s;
}

export { totalDebt };
