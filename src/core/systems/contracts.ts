import { balance } from '../../data';
import { acceptBlock, clientRejects, contractPayout, fitsContract, newOffer, templateOf } from '../contracts/info';
import { DAY_MS, gameDay } from '../day';
import { book } from '../ledger';
import { closeDeal } from '../sales/deal';
import { dealerVanished } from '../worldEvents/info';
import type { Contract } from '../../schemas/contracts';
import type { GameState } from '../state';
import { noop, type System, type SystemResult } from './types';

export type ContractAction =
  | { type: 'contract.accept'; contractId: string }
  | { type: 'contract.deliver'; contractId: string; carId: string }
  | { type: 'contract.tick' };

const cfg = () => balance.contracts;
const withList = (s: GameState, list: Contract[]): GameState => ({ ...s, contracts: { ...s.contracts, list } });
const without = (s: GameState, id: string): GameState => withList(s, s.contracts.list.filter((c) => c.id !== id));

/** Срыв срока: контракт снят, залог (уже уплачен) потерян, репутации — столько же, сколько дал бы контракт (не ниже нуля). */
function fail(s: GameState, c: Contract): SystemResult {
  const loss = Math.min(s.reputation, templateOf(c)?.reputation ?? 0);
  return { state: { ...without(s, c.id), reputation: s.reputation - loss }, events: [{ type: 'contract.failed', contractId: c.id, templateId: c.templateId, reputation: loss }] };
}

/** Последняя машина сдана: залог назад, бонус от выплаченного, репутация. */
function complete(s: GameState, c: Contract): SystemResult {
  const t = templateOf(c)!;
  const bonus = Math.round(c.earned * cfg().bonusShare);
  const next = book({ ...without(s, c.id), reputation: s.reputation + t.reputation }, 'sale', t.deposit + bonus, c.id);
  return { state: next, events: [{ type: 'money.changed', delta: t.deposit + bonus }, { type: 'contract.done', contractId: c.id, templateId: c.templateId, bonus, reputation: t.reputation }] };
}

/**
 * Крупные контракты (эндгейм): клиент через дилера заказывает партию. Принять — залог; каждая машина — по рынку с надбавкой,
 * без торга (сделка закрывается как продажа этому дилеру); последняя — залог назад, бонус и репутация; срок вышел — срыв.
 * Предложения приходят на тике раз в `everyDays` дней.
 */
export const contractsSystem: System<ContractAction> = (state, action) => {
  switch (action?.type) {
    case 'contract.accept': {
      if (acceptBlock(state, action.contractId)) return noop(state);
      const c = state.contracts.list.find((x) => x.id === action.contractId)!;
      const t = templateOf(c)!;
      const list = state.contracts.list.map((x) => (x.id === c.id ? { ...x, accepted: true, deadlineMs: state.clock.gameMs + t.days * DAY_MS } : x));
      const next = book(withList(state, list), 'sale', -t.deposit, c.id);
      return { state: next, events: [{ type: 'money.changed', delta: -t.deposit }, { type: 'contract.accepted', contractId: c.id, templateId: c.templateId }] };
    }

    case 'contract.deliver': {
      const c = state.contracts.list.find((x) => x.id === action.contractId);
      const car = state.garage.find((x) => x.id === action.carId);
      const t = c && templateOf(c);
      if (!c || !t || !car || !c.accepted || state.clock.gameMs >= c.deadlineMs || !fitsContract(car, c) || state.sales.offers[car.id]) return noop(state);
      // Посредник пропал (мировое событие): сдавать некому, пока не вернётся — срок идёт.
      if (dealerVanished(state, t.dealerId)) return noop(state);
      // Клиент осмотрел машину: лист приукрашен — не берёт и запоминает; машина остаётся у игрока, контракт ждёт другую.
      if (clientRejects(car, t)) {
        const list = state.contracts.list.map((x) => (x.id === c.id ? { ...x, rejected: [...(x.rejected ?? []), car.id] } : x));
        return { state: withList(state, list), events: [{ type: 'contract.rejected', contractId: c.id, carId: car.id }] };
      }
      const price = contractPayout(car, c);
      const sold = closeDeal(state, car.id, t.dealerId, 'JPY', price);
      const updated = { ...c, delivered: c.delivered + 1, earned: c.earned + price };
      const s = withList(sold.state, sold.state.contracts.list.map((x) => (x.id === c.id ? updated : x)));
      const events = [...sold.events, { type: 'contract.delivered' as const, contractId: c.id, carId: car.id, price }];
      if (updated.delivered < t.count) return { state: s, events };
      const done = complete(s, updated);
      return { state: done.state, events: [...events, ...done.events] };
    }

    case 'contract.tick': {
      const now = state.clock.gameMs;
      let s = state;
      const events: SystemResult['events'] = [];
      for (const c of state.contracts.list) {
        if (!c.accepted && now >= c.buyByMs) s = without(s, c.id); // не принят вовремя: клиент ушёл к другому, без штрафа
        else if (c.accepted && now >= c.deadlineMs) {
          const r = fail(s, c);
          s = r.state;
          events.push(...r.events);
        }
      }
      const day = gameDay(s);
      const offer = newOffer(s, day);
      if (offer) {
        s = { ...s, contracts: { list: [...s.contracts.list, offer], nextId: s.contracts.nextId + 1, lastOfferDay: day } };
        events.push({ type: 'contract.offered', contractId: offer.id, templateId: offer.templateId });
      }
      return s === state ? noop(state) : { state: s, events };
    }
  }
  return noop(state);
};
