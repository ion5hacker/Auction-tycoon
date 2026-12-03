import { countryAccepts } from '../market/age';
import { balance, carrierById, countryById } from '../../data';
import { statMod } from '../effects';
import type { Car } from '../logistics/types';
import { Rng } from '../rng';
import type { GameState } from '../state';
import { carrierFull, shippingQuote } from '../logistics/quote';
import { book } from '../ledger';
import type { GameEvent } from '../events';
import { meetsRequires } from '../requires';
import { hasStaff } from '../staff/effects';
import { noop, type System } from './types';
import { DAY_MS } from '../day';
import { storageDue } from '../storage/info';
import { containerOf } from '../containers/info';

export type LogisticsAction =
  | { type: 'ship.dispatch'; carId: string; countryId: string; portId: string; carrierId: string; insured?: boolean }
  | { type: 'ship.tick' }
  /** Заплатить штраф таможне и забрать задержанную машину сразу. */
  | { type: 'ship.release'; carId: string };

/**
 * Повреждение при перевозке: шанс = риск перевозчика × эффекты (`damageRisk`), размер — доля цены из баланса.
 * Бросок на отдельном потоке от (сид, машина): результат не зависит от того, когда игрок открыл игру.
 */
function rollDamage(state: GameState, car: Car): number {
  const carrier = carrierById.get(car.shipment?.carrierId ?? '');
  if (!carrier) return 0;
  const rng = Rng.from(`${state.seed}:${car.id}:damage`);
  if (rng.float() >= Math.min(1, carrier.damageRisk * statMod(state, 'damageRisk', { country: car.shipment?.countryId }))) return 0;
  const { minShare, maxShare } = balance.logistics.damage;
  return Math.round((minShare + rng.float() * (maxShare - minShare)) * 100) / 100;
}

/** Страховая премия: доля полной стоимости машины (`balance.insurance.rate`), до целых йен. */
export const insurancePremium = (cost: number): number => Math.round(cost * balance.insurance.rate);

/**
 * Арест на таможне при прибытии: шанс `customs.seizeChance` × стат `customsRisk` (таможенный кризис его поднимает).
 * Бросок детерминирован по (сид, машина). Юрист в штате сокращает срок и штраф (× `lawyerMult`).
 */
function rollSeizure(state: GameState, car: Car, now: number): Car['seized'] {
  const c = balance.customs;
  if (Rng.from(`${state.seed}:${car.id}:customs`).float() >= Math.min(1, c.seizeChance * statMod(state, 'customsRisk', { country: car.shipment?.countryId }))) return null;
  const mult = hasStaff(state, 'lawyer') ? c.lawyerMult : 1;
  return { untilMs: now + Math.round(c.holdDays * mult * DAY_MS), fine: Math.round(car.cost * c.fineShare * mult) };
}

/**
 * Логистика: отправка машины выбранным маршрутом (порт + перевозчик) и доставка по таймеру игровых часов.
 * Цена, время и расписание — `shippingQuote`; при прибытии бросок на повреждение (`rollDamage`).
 */
export const logisticsSystem: System<LogisticsAction> = (state, action) => {
  if (action?.type === 'ship.dispatch') {
    const car = state.garage.find((c) => c.id === action.carId);
    const country = countryById.get(action.countryId);
    if (!car || car.status !== 'in_garage' || car.repair || containerOf(state, car.id) || !country || !meetsRequires(state, country.requires) || !countryAccepts(country, car.lot.year) || carrierFull(state, action.carrierId)) return noop(state);
    const quote = shippingQuote(state, { hallId: car.lot.hallId, countryId: country.id, portId: action.portId, carrierId: action.carrierId });
    if (!quote) return noop(state);
    const insured = action.insured === true;
    const total = quote.total + (insured ? insurancePremium(car.cost) : 0);
    const storage = storageDue(state, car); // стоянка в Японии отпускает машину, только когда хранение оплачено
    if (state.money < total + storage) return noop(state);
    // Машина ждёт ближайший рейс перевозчика: `departedAtMs` — время вылета (может быть в будущем).
    const shipment = { countryId: country.id, portId: action.portId, carrierId: action.carrierId, departedAtMs: quote.departsAtMs, arrivesAtMs: quote.arrivesAtMs, fee: total, insured, ...(storage > 0 ? { storage } : {}) };
    const s = book({ ...state, garage: state.garage.map((c) => (c === car ? { ...c, status: 'shipping', shipment } : c)) }, 'freight', -total, car.id);
    return {
      state: book(s, 'storage', -storage, car.id),
      events: [{ type: 'money.changed', delta: -(total + storage) }, { type: 'ship.sent', carId: car.id, countryId: country.id }],
    };
  }

  if (action?.type === 'ship.tick') {
    const now = state.clock.gameMs;
    const events: GameEvent[] = [];
    const payouts: { carId: string; amount: number }[] = [];
    const garage = state.garage.map((c) => {
      if (c.status !== 'shipping' || !c.shipment || c.shipment.arrivesAtMs > now) return c;
      events.push({ type: 'ship.arrived', shipId: c.id });
      const seized = rollSeizure(state, c, c.shipment.arrivesAtMs);
      if (seized) events.push({ type: 'ship.seized', shipId: c.id, untilMs: seized.untilMs, fine: seized.fine });
      const damage = rollDamage(state, c);
      if (damage > 0) {
        events.push({ type: 'ship.damaged', shipId: c.id, damage });
        // Страховка возмещает потерю цены: долю повреждения от застрахованной стоимости (полной цены покупки).
        if (c.shipment.insured) payouts.push({ carId: c.id, amount: Math.round(c.cost * damage) });
      }
      return { ...c, status: 'arrived' as const, damage, seized, idleSinceMs: c.shipment.arrivesAtMs };
    });
    // Срок задержания вышел — таможня отпускает машину бесплатно (в том числе задним числом при офлайн-догоне).
    const released = garage.map((c) => {
      if (!c.seized || c.seized.untilMs > now) return c;
      events.push({ type: 'ship.released', shipId: c.id, paid: 0 });
      return { ...c, seized: null };
    });
    if (!events.length) return noop(state);
    let s: GameState = { ...state, garage: released };
    for (const p of payouts) {
      s = book(s, 'sale', p.amount, p.carId);
      events.push({ type: 'ship.insured', shipId: p.carId, amount: p.amount }, { type: 'money.changed', delta: p.amount });
    }
    return { state: s, events };
  }

  if (action?.type === 'ship.release') {
    const car = state.garage.find((c) => c.id === action.carId);
    if (!car?.seized || state.money < car.seized.fine) return noop(state);
    const fine = car.seized.fine;
    const s = book({ ...state, garage: state.garage.map((c) => (c === car ? { ...c, seized: null } : c)) }, 'freight', -fine, car.id);
    return { state: s, events: [{ type: 'ship.released', shipId: car.id, paid: fine }, { type: 'money.changed', delta: -fine }] };
  }

  return noop(state);
};
