import { biddingSystem, type BiddingAction } from './systems/bidding';
import { bidderSystem, type BidderAction } from './systems/bidder';
import { dueBidderOrder } from './bidder/due';
import { auctionById, balance } from '../data';
import { progressionSystem } from './systems/progression';
import { fxSystem, type FxAction } from './systems/fx';
import { loansSystem, type LoanAction } from './systems/loans';
import { perksSystem, type PerkAction } from './systems/perks';
import { officeSystem, type OfficeAction } from './systems/office';
import { staffSystem, type StaffAction } from './systems/staff';
import { dealersSystem, type DealerAction } from './systems/dealers';
import { branchesSystem, type BranchAction } from './systems/branches';
import { fleetSystem, type FleetAction } from './systems/fleet';
import { warehousesSystem, type WarehouseAction } from './systems/warehouses';
import { tenderSystem, type TenderAction } from './systems/tender';
import { tutorialSystem, type TutorialAction } from './systems/tutorial';
import { rivalsSystem } from './systems/rivals';
import { storySystem, type StoryAction } from './systems/story';
import { questsSystem, type QuestAction } from './systems/quests';
import { eventsSystem, type WorldEventAction } from './systems/events';
import { auctionSystem, type HallAction } from './systems/auction';
import { ordersSystem, type OrderAction } from './systems/orders';
import { financeSystem, type FinanceAction } from './systems/finance';
import { logisticsSystem, type LogisticsAction } from './systems/logistics';
import type { GameEvent } from './events';
import type { GameState } from './state';
import type { SystemResult } from './systems/types';

export type GameAction = BiddingAction | FinanceAction | LogisticsAction | DealerAction | StaffAction | BidderAction | OfficeAction | PerkAction | LoanAction | FxAction | OrderAction | HallAction | WorldEventAction | QuestAction | TutorialAction | TenderAction | WarehouseAction | FleetAction | BranchAction | StoryAction;

/** Маршрутизация действия в систему по префиксу типа. Системы друг друга не знают. */
export function applyAction(state: GameState, action: GameAction): SystemResult {
  const r = route(state, action);
  if (r.events.length === 0) return r;
  // События систем награждаются опытом: прогрессия общается с остальными только через них.
  // Задания видят события систем и сами порождают `quest.done` (опыт и деньги); прогрессия — последняя, она награждает опытом всё.
  const isQuest = (action as { type?: string } | null)?.type?.startsWith('quest.');
  // Штат первым считает по событиям нагрузку биддеров (выгорание); его события («устал», «ушёл») видят все дальше.
  const sf = staffSystem(r.state, { type: 'staff.events', events: r.events });
  const own = [...r.events, ...sf.events];
  const rv = rivalsSystem(sf.state, { type: 'rival.events', events: own });
  const q = isQuest ? { state: rv.state, events: [] } : questsSystem(rv.state, { type: 'quest.events', events: own });
  const all = [...own, ...q.events];
  const p = progressionSystem(q.state, { type: 'progress.events', events: all });
  const done = [...all, ...p.events];
  // Сюжет — последний: видит и события прогрессии (`rank.up`), сам событий не порождает.
  const st = storySystem(p.state, { type: 'story.events', events: done });
  return st.state !== r.state || done.length !== r.events.length ? { state: st.state, events: done } : r;
}

function route(state: GameState, action: GameAction): SystemResult {
  const type = (action as { type?: string } | null)?.type ?? '';
  if (type.startsWith('bid.') || type.startsWith('neg.')) return biddingSystem(state, action as BiddingAction);
  if (type.startsWith('pay.')) return financeSystem(state, action as FinanceAction);
  if (type.startsWith('ship.')) return logisticsSystem(state, action as LogisticsAction);
  if (type.startsWith('sale.')) return dealersSystem(state, action as DealerAction);
  if (type.startsWith('branch.')) return branchesSystem(state, action as BranchAction);
  if (type.startsWith('fleet.')) return fleetSystem(state, action as FleetAction);
  if (type.startsWith('warehouse.')) return warehousesSystem(state, action as WarehouseAction);
  if (type.startsWith('tender.')) return tenderSystem(state, action as TenderAction);
  if (type.startsWith('story.')) return storySystem(state, action as StoryAction);
  if (type.startsWith('tutorial.')) return tutorialSystem(state, action as TutorialAction);
  if (type.startsWith('quest.')) return questsSystem(state, action as QuestAction);
  if (type.startsWith('event.')) return eventsSystem(state, action as WorldEventAction);
  if (type.startsWith('hall.')) return auctionSystem(state, action as HallAction);
  if (type.startsWith('order.')) return ordersSystem(state, action as OrderAction);
  if (type.startsWith('bidder.')) return bidderSystem(state, action as BidderAction);
  if (type.startsWith('fx.')) return fxSystem(state, action as FxAction);
  if (type.startsWith('loan.')) return loansSystem(state, action as LoanAction);
  if (type.startsWith('perk.')) return perksSystem(state, action as PerkAction);
  if (type.startsWith('office.')) return officeSystem(state, action as OfficeAction);
  if (type.startsWith('staff.')) return staffSystem(state, action as StaffAction);
  return { state, events: [] };
}

/**
 * Один шаг игрового времени: торги, поручения биддера, доставка и зарплаты догоняют `state.clock.gameMs`.
 * Поручения исполняются по очереди (одно окно торгов): каждое начинается, когда закончилось предыдущее,
 * поэтому при долгом отсутствии игрока все они доигрываются задним числом в правильном порядке.
 */
export function tickAll(state: GameState): SystemResult {
  const events: GameEvent[] = [];
  let s = state;
  const run = (action: GameAction) => {
    const r = applyAction(s, action);
    s = r.state;
    events.push(...r.events);
  };
  run({ type: 'bid.prune' }); // до догона: итоги поручений, доигранных задним числом, видны до следующего тика
  run({ type: 'bid.tick' });
  run({ type: 'bidder.tick' });
  run({ type: 'tender.tick' });
  for (let i = 0; i <= balance.bidder.maxOrders; i++) {
    const due = dueBidderOrder(s);
    if (!due) break;
    const { lot, limit } = due.order;
    run({ type: 'bid.start', lot, hall: auctionById.get(lot.hallId)!, limit, atMs: due.atMs, by: 'bidder' });
    run({ type: 'bidder.take', lotId: lot.id });
    run({ type: 'bid.tick' });
    run({ type: 'bidder.tick' });
  }
  for (const type of ['ship.tick', 'fx.tick', 'event.tick', 'quest.tick', 'sale.tick', 'order.tick', 'office.tick', 'warehouse.tick', 'fleet.tick', 'branch.tick', 'loan.tick', 'staff.tick', 'story.tick'] as const) run({ type });
  return { state: s, events };
}
