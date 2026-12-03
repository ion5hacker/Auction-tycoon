import { balance, dealerById } from '../../data';
import { statMod } from '../effects';
import { dealerPayDelayMs, trustAfterSale, trustOf } from '../dealers/trust';
import { rateOf, toYen, baseRateOf } from '../fx/rates';
import { book } from '../ledger';
import { addToMarket } from '../market/saturation';
import { storageDue } from '../storage/info';
import type { GameState } from '../state';
import type { SystemResult } from '../systems/types';
import type { Deal } from './types';

/**
 * Закрывает сделку: машина уходит дилеру, деньги — игроку (сразу или после задержки оплаты),
 * запись в журнал и книгу учёта. `local` — цена в валюте торга; в йены она переводится по курсу на момент продажи.
 * `prepaid` — аванс, уже полученный от дилера: к выплате (деньги или долг) остаётся цена минус аванс.
 * Общая для обычной продажи с торгом и для выполнения заказа. Не система: событий других систем не слушает.
 */
export function closeDeal(state: GameState, carId: string, dealerId: string, currency: string, local: number, prepaid = 0): SystemResult {
  const car = state.garage.find((c) => c.id === carId)!;
  const freight = car.shipment?.fee ?? 0;
  const price = toYen(state, currency, local);
  // Хранение в стране прибытия удерживается из оплаты дилера (не больше неё); японское уже оплачено при отправке.
  const abroad = Math.min(storageDue(state, car), Math.max(0, price - prepaid));
  const storage = (car.shipment?.storage ?? 0) + abroad;
  const deal: Deal = {
    carId: car.id,
    modelId: car.lot.modelId,
    dealerId,
    countryId: car.shipment!.countryId,
    soldAtMs: state.clock.gameMs,
    salePrice: price,
    currency,
    local,
    rate: rateOf(state, currency),
    fxEffect: price - Math.round(local * baseRateOf(currency)),
    cost: car.cost,
    freight,
    ...(storage > 0 ? { storage } : {}),
    profit: price - car.cost - freight - storage,
  };
  const { [carId]: _closed, ...offers } = state.sales.offers;
  const scope = { country: car.shipment!.countryId }; // свой филиал в стране дилера
  const dealer = dealerById.get(dealerId);
  const delay = dealer ? dealerPayDelayMs(state, dealer) : 0;
  // Опыт, журнал и доверие — при продаже; деньги — сразу или когда дилер заплатит (задержка оплаты — его характер).
  const sold: GameState = {
    ...addToMarket(state, car.shipment!.countryId, car.lot.modelId),
    garage: state.garage.filter((c) => c !== car),
    trust: { ...state.trust, [dealerId]: trustAfterSale(trustOf(state, dealerId), statMod(state, 'trustGain', scope)) },
    sales: {
      offers,
      journal: [deal, ...state.sales.journal].slice(0, balance.sales.journalLimit),
      stats: { deals: state.sales.stats.deals + 1, profit: state.sales.stats.profit + deal.profit },
    },
  };
  const sale = { type: 'car.sold' as const, carId: car.id, dealerId, price, profit: deal.profit };
  if (delay > 0) {
    const receivable = { carId: car.id, dealerId, amount: price - prepaid, dueAtMs: deal.soldAtMs + delay, ...(abroad > 0 ? { storage: abroad } : {}) };
    return { state: { ...sold, receivables: [...sold.receivables, receivable] }, events: [sale] };
  }
  const due = price - prepaid;
  const next = book(book(sold, 'sale', due, car.id, deal.soldAtMs), 'storage', -abroad, car.id, deal.soldAtMs);
  return { state: next, events: [{ type: 'money.changed', delta: due - abroad }, sale] };
}
