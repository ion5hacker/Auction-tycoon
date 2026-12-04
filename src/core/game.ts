import { dueBidderOrder } from './bidder/due';
import { runCrew } from './crew/run';
import { auctionById, balance } from '../data';
import { route, type GameAction } from './router';
import { progressionSystem } from './systems/progression';
import { questsSystem } from './systems/quests';
import { rivalsSystem } from './systems/rivals';
import { achievementsSystem } from './systems/achievements';
import { staffSystem } from './systems/staff';
import { storySystem } from './systems/story';
import type { GameEvent } from './events';
import type { GameState } from './state';
import type { SystemResult } from './systems/types';

export type { GameAction };

/** Действие → система (таблица в router.ts), затем события раздаются соперникам, заданиям, прогрессии и сюжету. */
export function applyAction(state: GameState, action: GameAction): SystemResult {
  if (state.bankruptcy) return { state, events: [] }; // банкрот: игра замерла, дальше — только новая игра
  const r = route(state, action);
  if (r.events.length === 0) return r;
  // События систем награждаются опытом: прогрессия общается с остальными только через них.
  // Задания видят события систем и сами порождают `quest.done` (опыт и деньги); прогрессия — последняя, она награждает опытом всё.
  const isQuest = action.type.startsWith('quest.');
  // Штат первым считает по событиям нагрузку биддеров (выгорание); его события («устал», «ушёл») видят все дальше.
  const sf = staffSystem(r.state, { type: 'staff.events', events: r.events });
  const own = [...r.events, ...sf.events];
  const rv = rivalsSystem(sf.state, { type: 'rival.events', events: own });
  const q = isQuest ? { state: rv.state, events: [] } : questsSystem(rv.state, { type: 'quest.events', events: own });
  const all = [...own, ...q.events];
  const p = progressionSystem(q.state, { type: 'progress.events', events: all });
  const prog = [...all, ...p.events];
  // Достижения — после прогрессии (цель «ранг» видит `rank.up`), до сюжета (финальная сцена наследия).
  const ac = achievementsSystem(p.state, { type: 'achievement.events', events: prog });
  const done = [...prog, ...ac.events];
  // Сюжет — последний: видит и события прогрессии (`rank.up`) и достижений, сам событий не порождает.
  const st = storySystem(ac.state, { type: 'story.events', events: done });
  return st.state !== r.state || done.length !== r.events.length ? { state: st.state, events: done } : r;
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
  run({ type: 'rival.tick' }); // кошельки соперников пополнены до того, как они сядут за сегодняшние лоты
  run({ type: 'bid.tick' });
  run({ type: 'bidder.tick' });
  run({ type: 'tender.tick' });
  // Штат делает свою работу сам (казначей, логист, агенты, закупщики) — до того, как биддеры возьмут сегодняшние поручения.
  runCrew(() => s, run);
  for (let i = 0; i <= balance.bidder.maxOrders; i++) {
    const due = dueBidderOrder(s);
    if (!due) break;
    const { lot, limit } = due.order;
    run({ type: 'bid.start', lot, hall: auctionById.get(lot.hallId)!, limit, atMs: due.atMs, by: 'bidder' });
    // Торги не начались (зал закрыт событием, аккредитация приостановлена) — поручение снимается с причиной, а не «берётся».
    if (!s.bidding.sessions.some((x) => x.lot.id === lot.id)) {
      run({ type: 'bidder.fail', lotId: lot.id });
      continue;
    }
    run({ type: 'bidder.take', lotId: lot.id });
    run({ type: 'bid.tick' });
    run({ type: 'bidder.tick' });
  }
  for (const type of ['ship.tick', 'repair.tick', 'fx.tick', 'event.tick', 'quest.tick', 'sale.tick', 'order.tick', 'contract.tick', 'office.tick', 'warehouse.tick', 'fleet.tick', 'branch.tick', 'loan.tick', 'staff.tick', 'tutorial.tick', 'story.tick'] as const) run({ type });
  return { state: s, events };
}
