import { auctions, balance, carById, countryById, dealers } from '../data';
import { availableMoney, bidStatus, costParamsFor, maxAffordablePrice, sessionFor } from '../core/bidding/cost';
import type { AuctionHall } from '../schemas/auctions';
import { applyAction, tickAll, type GameAction } from '../core/game';
import { generateLots, isAuctionDay } from '../core/lots/generate';
import { localValue } from '../core/sales/pricing';
import { saturationAhead } from '../core/market/saturation';
import { askStepOf } from '../core/fx/rates';
import { cheapestRoute } from '../core/logistics/quote';
import type { Lot } from '../core/lots/types';
import type { GameState } from '../core/state';
import { dayOf } from '../core/clock';

/** Параметры стратегии бота-игрока. Всё, что бот «знает», игрок тоже видит: лист лота, не скрытое. */
export interface Strategy {
  /** Какую долю ожидаемой выручки (за вычетом всех затрат) бот хочет заработать. */
  margin: number;
  /** Сколько лотов в день бот готов торговать. */
  maxLotsPerDay: number;
  /** Во сколько раз бот просит больше текущего предложения дилера. */
  askMarkup: number;
  /** Ожидаемая доля потолка дилера, которую бот закладывает в цену продажи. */
  resaleShare: number;
}

export const DEFAULT_STRATEGY: Strategy = { margin: 0.1, maxLotsPerDay: 6, askMarkup: 1.05, resaleShare: 0.93 };

const hall = auctions[0]!;
const country = countryById.get('russia')!;
const dealer = dealers[0]!;
const dayMs = balance.dayLengthMinutes * 60_000;

const apply = (s: GameState, a: GameAction): GameState => applyAction(s, a).state;

/** Двигает игровые часы на dt и догоняет торги, доставку и предложения. */
export function advance(s: GameState, dt: number): GameState {
  return tickAll({ ...s, clock: { ...s.clock, gameMs: s.clock.gameMs + dt } }).state;
}

/** Предельная ставка бота: лимит, при котором сделка всё ещё даёт `margin`. 0 — лот не интересен. */
export function botLimit(state: GameState, lot: Lot, st: Strategy): number {
  const model = carById.get(lot.modelId)!;
  const expected = localValue(lot, model, country, lot.grade) * saturationAhead(state, country.id, model.id) * st.resaleShare;
  const budget = expected * (1 - st.margin) - (cheapestRoute(state, hall.id, country.id)?.quote.total ?? 0);
  const price = maxAffordablePrice(budget, costParamsFor(hall, state));
  const limit = Math.floor(price / hall.bidStep) * hall.bidStep;
  return limit >= lot.startPrice ? limit : 0;
}

/** Деньги на отправку: все машины, которые уже куплены или стоят на складе, плюс будущая покупка. */
function shipReserve(s: GameState): number {
  const waiting = s.purchases.length + s.garage.filter((c) => c.status === 'in_garage').length;
  return (cheapestRoute(s, hall.id, country.id)?.quote.total ?? 0) * (waiting + 1);
}

/** Реакция бота на перебивку: как была у бесплатной автоставки (её больше нет — игрок ставит руками). */
const REACT_MS = balance.bidding.autoBidDelayMs;

/** Торгует один лот до конца руками: перебивает, пока следующая ставка не выше лимита и по карману. */
export function tradeLot(s0: GameState, lot: Lot, at: AuctionHall, limit: number): GameState {
  let s = apply(s0, { type: 'bid.start', lot, hall: at });
  for (let i = 0; sessionFor(s, lot.id) && i < 100_000; i++) {
    const { amount, blocked } = bidStatus(s, lot.id);
    if (blocked === null && amount <= limit) s = apply(s, { type: 'bid.place', lotId: lot.id });
    s = advance(s, REACT_MS);
  }
  return s;
}

/** Закупка дня: лучшие по ожидаемой марже лоты, пока хватает денег. */
function buyDay(s0: GameState, day: number, st: Strategy): GameState {
  let s = s0;
  const picks = generateLots(hall, day, s.seed)
    .map((lot) => ({ lot, limit: botLimit(s, lot, st) }))
    .filter((c) => c.limit > 0)
    .sort((a, b) => b.limit / b.lot.startPrice - a.limit / a.lot.startPrice)
    .slice(0, st.maxLotsPerDay);
  for (const { lot, limit } of picks) {
    if (dayOf(s.clock.gameMs, dayMs) !== day) break;
    // Не тратим деньги, которых потом не хватит отправить машину: иначе она стоит на складе без выручки.
    const cap = Math.floor(maxAffordablePrice(availableMoney(s) - shipReserve(s), costParamsFor(hall, s)) / hall.bidStep) * hall.bidStep;
    const capped = Math.min(limit, cap);
    if (capped < lot.startPrice) continue;
    s = tradeLot(s, lot, hall, capped);
  }
  return s;
}

/** Оплата, отправка, продажа: всё, что можно сделать с тем, что уже есть. */
export function manage(s0: GameState, st: Strategy): GameState {
  let s = s0;
  for (const p of s.purchases) s = apply(s, { type: 'pay.purchase', lotId: p.lot.id });
  for (const c of s.garage) {
    const best = c.status === 'in_garage' ? cheapestRoute(s, c.lot.hallId, country.id) : null;
    if (best) s = apply(s, { type: 'ship.dispatch', carId: c.id, countryId: country.id, portId: best.route.portId, carrierId: best.route.carrierId });
  }
  for (const c of s.garage) {
    if (c.status !== 'arrived') continue;
    s = apply(s, { type: 'sale.open', carId: c.id, dealerId: dealer.id });
    for (let r = 0; r < balance.sales.rounds && s.sales.offers[c.id]; r++) {
      const o = s.sales.offers[c.id]!;
      const step = askStepOf(o.currency);
      const price = Math.ceil((o.offer * st.askMarkup) / step) * step;
      s = apply(s, { type: 'sale.ask', carId: c.id, price });
    }
    if (s.sales.offers[c.id]) s = apply(s, { type: 'sale.accept', carId: c.id });
  }
  return s;
}

/** Один игровой день: закупка на аукционе (в дни торгов), затем время идёт до конца дня. */
export function playDay(s0: GameState, day: number, st: Strategy): GameState {
  let s = manage(s0, st);
  if (isAuctionDay(hall, day)) s = buyDay(s, day, st);
  const end = (day + 1) * dayMs;
  while (s.clock.gameMs < end) {
    s = manage(s, st);
    s = advance(s, Math.min(30_000, end - s.clock.gameMs));
  }
  return s;
}
