import { balance, carById, countryById, dealerById } from '../../data';
import { statMod } from '../effects';
import { addLedger } from '../ledger';
import { Rng } from '../rng';
import { payDelayMs, trustAfterSale, trustLevel, trustOf } from '../dealers/trust';
import { askStepOf, baseRateOf, toYen, rateOf } from '../fx/rates';
import { dealerCeiling, hasHiddenIssues, roundTo } from '../sales/pricing';
import type { Deal, SaleOffer } from '../sales/types';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type DealerAction =
  | { type: 'sale.open'; carId: string; dealerId: string }
  | { type: 'sale.ask'; carId: string; price: number }
  | { type: 'sale.accept'; carId: string }
  | { type: 'sale.tick' };

const cfg = balance.sales;

const withOffer = (s: GameState, o: SaleOffer): GameState => ({ ...s, sales: { ...s.sales, offers: { ...s.sales.offers, [o.carId]: o } } });

/**
 * Закрывает сделку: машина уходит дилеру, деньги — игроку, запись в журнал и книгу учёта.
 * `local` — цена в валюте торга; в йены она переводится по курсу на момент продажи (курс не фиксируется).
 */
function sell(state: GameState, o: SaleOffer, local: number): SystemResult {
  const car = state.garage.find((c) => c.id === o.carId)!;
  const freight = car.shipment?.fee ?? 0;
  const price = toYen(state, o.currency, local);
  const deal: Deal = {
    carId: car.id,
    modelId: car.lot.modelId,
    dealerId: o.dealerId,
    countryId: car.shipment!.countryId,
    soldAtMs: state.clock.gameMs,
    salePrice: price,
    currency: o.currency,
    local,
    rate: rateOf(state, o.currency),
    fxEffect: price - Math.round(local * baseRateOf(o.currency)),
    cost: car.cost,
    freight,
    profit: price - car.cost - freight,
  };
  const { [o.carId]: _closed, ...offers } = state.sales.offers;
  const dealer = dealerById.get(o.dealerId);
  const delay = payDelayMs(state, o.dealerId, dealer?.payDelayMinutes ?? 0);
  // Опыт, журнал и доверие — при продаже; деньги — сразу или когда дилер заплатит (задержка оплаты — его характер).
  const sold: GameState = {
    ...state,
    garage: state.garage.filter((c) => c !== car),
    trust: { ...state.trust, [o.dealerId]: trustAfterSale(trustOf(state, o.dealerId)) },
    sales: {
      offers,
      journal: [deal, ...state.sales.journal].slice(0, cfg.journalLimit),
      stats: { deals: state.sales.stats.deals + 1, profit: state.sales.stats.profit + deal.profit },
    },
  };
  const sale = { type: 'car.sold' as const, carId: car.id, price, profit: deal.profit };
  if (delay > 0) {
    const receivable = { carId: car.id, dealerId: o.dealerId, amount: price, dueAtMs: deal.soldAtMs + delay };
    return { state: { ...sold, receivables: [...sold.receivables, receivable] }, events: [sale] };
  }
  const next = addLedger({ ...sold, money: sold.money + price }, { atMs: deal.soldAtMs, kind: 'sale', amount: price, carId: car.id });
  return { state: next, events: [{ type: 'money.changed', delta: price }, sale] };
}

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
      if (!car || !dealer || car.status !== 'arrived' || !car.shipment || state.sales.offers[car.id]) return noop(state);
      const country = countryById.get(car.shipment.countryId);
      const model = carById.get(car.lot.modelId);
      if (!country || !model || dealer.countryId !== country.id) return noop(state);

      const rng = new Rng(state.rng);
      const found = hasHiddenIssues(car.lot) && rng.float() < dealer.nitpick * statMod(state, 'dealerNitpick');
      const noise = rng.float() * 2 - 1;
      // Потолок считается в иенах по базовому курсу и переводится в валюту страны: дилер платит местными деньгами.
      const step = askStepOf(country.currency);
      const lvl = trustLevel(state, dealer.id);
      const trusted = { ...dealer, budget: Math.round(dealer.budget * lvl.budgetMult) }; // доверие повышает бюджет дилера
      const ceilingYen = dealerCeiling(car.lot, model, country, trusted, found, noise) * statMod(state, 'salePrice') * (1 - car.damage);
      const ceiling = roundTo(ceilingYen / baseRateOf(country.currency), step);
      const share = Math.min(0.99, cfg.opening.min + rng.float() * (cfg.opening.max - cfg.opening.min) + lvl.openingBonus);
      const offer = Math.min(ceiling, roundTo(ceiling * share, step));
      if (ceiling <= 0) return noop(state);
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
      return { state: withOffer({ ...state, rng: rng.state }, o), events: [] };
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
      const due = state.receivables.filter((r) => r.dueAtMs <= now);
      const expired = live.length !== Object.keys(state.sales.offers).length;
      if (!expired && due.length === 0) return noop(state);
      let s = expired ? { ...state, sales: { ...state.sales, offers: Object.fromEntries(live) } } : state;
      const events: SystemResult['events'] = [];
      if (due.length > 0) {
        // Дилер заплатил: деньги приходят, продажа записывается в книгу учёта в день оплаты (кассовый учёт).
        s = { ...s, receivables: s.receivables.filter((r) => r.dueAtMs > now) };
        for (const r of due) {
          s = addLedger({ ...s, money: s.money + r.amount }, { atMs: r.dueAtMs, kind: 'sale', amount: r.amount, carId: r.carId });
          events.push({ type: 'money.changed', delta: r.amount });
        }
      }
      return { state: s, events };
    }
  }
  return noop(state);
};
