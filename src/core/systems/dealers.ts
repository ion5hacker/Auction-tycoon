import { countryAccepts } from '../market/age';
import { balance, carById, countryById, dealerById } from '../../data';
import { statMod } from '../effects';
import { book } from '../ledger';
import { closeDeal } from '../sales/deal';
import { Rng } from '../rng';
import { trustLevel } from '../dealers/trust';
import { askStepOf, baseRateOf } from '../fx/rates';
import { dealerCeiling, hasHiddenIssues } from '../sales/pricing';
import { roundTo } from '../round';
import { dealerBoard, lotMatches } from '../sales/board';
import { saturationFactor } from '../market/saturation';
import { dealerVanished } from '../worldEvents/info';
import type { SaleOffer } from '../sales/types';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type DealerAction =
  | { type: 'sale.open'; carId: string; dealerId: string }
  | { type: 'sale.ask'; carId: string; price: number }
  | { type: 'sale.accept'; carId: string }
  | { type: 'sale.tick' };

const cfg = balance.sales;

/** Продажа по предложению дилера: сделка в валюте торга. */
const sell = (state: GameState, o: SaleOffer, local: number): SystemResult => closeDeal(state, o.carId, o.dealerId, o.currency, local);

const withOffer = (s: GameState, o: SaleOffer): GameState => ({ ...s, sales: { ...s.sales, offers: { ...s.sales.offers, [o.carId]: o } } });

export type AskBlock = 'none' | 'expired' | 'rounds' | 'step' | 'low';

/** Почему названная цена невозможна (null — можно). Для UI и системы. */
export function askBlock(state: GameState, carId: string, price: number): AskBlock | null {
  const o = state.sales.offers[carId];
  if (!o) return 'none';
  if (state.clock.gameMs >= o.expiresAtMs) return 'expired';
  if (o.roundsLeft <= 0) return 'rounds';
  if (!Number.isInteger(price) || price % askStepOf(o.currency) !== 0) return 'step';
  if (price <= o.offer) return 'low';
  return null;
}

/** Шанс согласия: 100% на текущем предложении дилера, 0% на его потолке. */
export function acceptChance(price: number, offer: number, ceiling: number): number {
  if (price > ceiling) return 0;
  return ceiling <= offer ? 1 : Math.min(1, Math.max(0, (ceiling - price) / (ceiling - offer)));
}

/**
 * Продажа дилеру. Дилер делает первое предложение ниже своего потолка; игрок называет цену
 * (шанс согласия падает к потолку) или берёт предложение. После отказа дилер добавляет часть разрыва.
 */
export const dealersSystem: System<DealerAction> = (state, action) => {
  switch (action?.type) {
    case 'sale.open': {
      const car = state.garage.find((c) => c.id === action.carId);
      const dealer = dealerById.get(action.dealerId);
      if (!car || !dealer || car.status !== 'arrived' || car.seized || car.repair || !car.shipment || state.sales.offers[car.id] || dealerVanished(state, dealer.id)) return noop(state);
      const country = countryById.get(car.shipment.countryId);
      const model = carById.get(car.lot.modelId);
      if (!country || !model || dealer.countryId !== country.id || !countryAccepts(country, car.lot.year)) return noop(state);

      const rng = new Rng(state.rng);
      const found = hasHiddenIssues(car.lot) && rng.float() < dealer.nitpick * statMod(state, 'dealerNitpick', { country: country.id });
      const noise = rng.float() * 2 - 1;
      // Потолок считается в иенах по базовому курсу и переводится в валюту страны: дилер платит местными деньгами.
      const step = askStepOf(country.currency);
      const lvl = trustLevel(state, dealer.id);
      const trusted = { ...dealer, budget: Math.round(dealer.budget * lvl.budgetMult) }; // доверие повышает бюджет дилера
      // Машина под сегодняшнее объявление этого дилера — надбавка (эффект доски, см. core/sales/boardEffects.ts).
      const fitsNotice = dealerBoard(state).some((w) => w.dealerId === dealer.id && lotMatches(car.lot, w));
      const scope = { country: country.id, dealer: dealer.id, fitsNotice, model: model.id, carClass: model.class };
      // Насыщение: недавно завезённая в страну модель дешевле (core/market/saturation.ts).
      const market = saturationFactor(state, country.id, model.id);
      const ceilingYen = dealerCeiling(car.lot, model, country, trusted, found, noise) * statMod(state, 'salePrice', scope) * market * (1 - car.damage);
      const ceiling = roundTo(ceilingYen / baseRateOf(country.currency), step);
      if (ceiling <= 0) return noop(state);
      const share = Math.min(0.99, cfg.opening.min + rng.float() * (cfg.opening.max - cfg.opening.min) + lvl.openingBonus);
      const offer = Math.min(ceiling, roundTo(ceiling * share, step));
      const o: SaleOffer = {
        carId: car.id,
        dealerId: dealer.id,
        currency: country.currency,
        offer,
        ceiling,
        found,
        roundsLeft: cfg.rounds,
        expiresAtMs: state.clock.gameMs + cfg.validMinutes * 60_000,
        rng: rng.int(0, 0x7fffffff),
      };
      const fraudFound = found && car.lot.hidden.fraud ? [{ type: 'fraud.found' as const, carId: car.id, dealerId: dealer.id, fraud: car.lot.hidden.fraud }] : [];
      return { state: withOffer({ ...state, rng: rng.state }, o), events: fraudFound };
    }

    case 'sale.accept': {
      const o = state.sales.offers[action.carId];
      return o && state.clock.gameMs < o.expiresAtMs ? sell(state, o, o.offer) : noop(state);
    }

    case 'sale.ask': {
      if (askBlock(state, action.carId, action.price)) return noop(state);
      const o = state.sales.offers[action.carId]!;
      const rng = new Rng(o.rng);
      if (action.price <= o.ceiling && rng.float() < acceptChance(action.price, o.offer, o.ceiling)) {
        return sell(state, o, action.price);
      }
      // Отказ: раунд потрачен; если цена не выше потолка, дилер поднимает предложение.
      const raised =
        action.price > o.ceiling ? o.offer : Math.min(o.ceiling, Math.max(o.offer, roundTo(o.offer + (o.ceiling - o.offer) * (dealerById.get(o.dealerId)?.raiseShare ?? cfg.raiseShare), askStepOf(o.currency))));
      return { state: withOffer(state, { ...o, offer: raised, roundsLeft: o.roundsLeft - 1, rng: rng.state }), events: [] };
    }

    case 'sale.tick': {
      const now = state.clock.gameMs;
      const live = Object.entries(state.sales.offers).filter(([, o]) => now < o.expiresAtMs);
      // Дилер пропал (событие `vanishDealer`): его долги не придут.
      const lost = state.receivables.filter((r) => dealerVanished(state, r.dealerId));
      const due = state.receivables.filter((r) => r.dueAtMs <= now && !lost.includes(r));
      const expired = live.length !== Object.keys(state.sales.offers).length;
      if (!expired && due.length === 0 && lost.length === 0) return noop(state);
      let s = expired ? { ...state, sales: { ...state.sales, offers: Object.fromEntries(live) } } : state;
      const events: SystemResult['events'] = [];
      if (lost.length > 0) {
        s = { ...s, receivables: s.receivables.filter((r) => !lost.includes(r)) };
        for (const r of lost) events.push({ type: 'debt.lost', dealerId: r.dealerId, carId: r.carId, amount: r.amount });
      }
      if (due.length > 0) {
        // Дилер заплатил: деньги приходят, продажа записывается в книгу учёта в день оплаты (кассовый учёт).
        s = { ...s, receivables: s.receivables.filter((r) => r.dueAtMs > now) };
        for (const r of due) {
          s = book(book(s, 'sale', r.amount, r.carId, r.dueAtMs), 'storage', -(r.storage ?? 0), r.carId, r.dueAtMs);
          events.push({ type: 'money.changed', delta: r.amount - (r.storage ?? 0) });
        }
      }
      return { state: s, events };
    }
  }
  return noop(state);
};
