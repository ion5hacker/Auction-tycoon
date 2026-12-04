import { auctionSystem } from './systems/auction';
import { bidderSystem } from './systems/bidder';
import { biddingSystem } from './systems/bidding';
import { branchesSystem } from './systems/branches';
import { dealersSystem } from './systems/dealers';
import { eventsSystem } from './systems/events';
import { financeSystem } from './systems/finance';
import { fleetSystem } from './systems/fleet';
import { fxSystem } from './systems/fx';
import { loansSystem } from './systems/loans';
import { logisticsSystem } from './systems/logistics';
import { officeSystem } from './systems/office';
import { ordersSystem } from './systems/orders';
import { perksSystem } from './systems/perks';
import { repairSystem } from './systems/repair';
import { rivalsSystem } from './systems/rivals';
import { collectionSystem } from './systems/collection';
import { crewSystem } from './systems/crew';
import { questsSystem } from './systems/quests';
import { staffSystem } from './systems/staff';
import { storySystem } from './systems/story';
import { tenderSystem } from './systems/tender';
import { tutorialSystem } from './systems/tutorial';
import { warehousesSystem } from './systems/warehouses';
import { containersSystem } from './systems/containers';
import { contractsSystem } from './systems/contracts';
import type { GameState } from './state';
import type { System, SystemResult } from './systems/types';

/**
 * Маршрут: префиксы типов действий и система. Тип проверяет, что КАЖДОЕ действие системы начинается с одного
 * из её префиксов (`bid.start` → 'bid'): иначе такое действие никогда не дошло бы до своей системы.
 */
export const via = <const P extends string, A extends { type: `${P}.${string}` }>(prefixes: readonly P[], system: System<A>) => ({ prefixes, system });

/** Таблица «префикс → система». Новая система — одна строка здесь; `GameAction` выводится отсюда. */
export const ROUTES = [
  via(['bid', 'neg'], biddingSystem),
  via(['pay'], financeSystem),
  via(['ship'], logisticsSystem),
  via(['sale'], dealersSystem),
  via(['branch'], branchesSystem),
  via(['fleet'], fleetSystem),
  via(['warehouse'], warehousesSystem),
  via(['tender'], tenderSystem),
  via(['story'], storySystem),
  via(['tutorial'], tutorialSystem),
  via(['quest'], questsSystem),
  via(['event'], eventsSystem),
  via(['hall'], auctionSystem),
  via(['order'], ordersSystem),
  via(['bidder'], bidderSystem),
  via(['fx'], fxSystem),
  via(['loan'], loansSystem),
  via(['perk'], perksSystem),
  via(['office'], officeSystem),
  via(['staff'], staffSystem),
  via(['repair'], repairSystem),
  via(['rival'], rivalsSystem),
  via(['collection'], collectionSystem),
  via(['crew'], crewSystem),
  via(['container'], containersSystem),
  via(['contract'], contractsSystem),
] as const;

/** Любое действие игры: объединение действий всех систем таблицы. */
export type GameAction = Parameters<(typeof ROUTES)[number]['system']>[1];

/** Префикс → система; один префикс — одна система (проверяется при загрузке). */
export function buildRouteTable(routes: readonly { prefixes: readonly string[]; system: unknown }[]): Map<string, System<GameAction>> {
  const table = new Map<string, System<GameAction>>();
  for (const r of routes) {
    for (const p of r.prefixes) {
      if (table.has(p)) throw new Error(`router: prefix "${p}" is routed twice`);
      table.set(p, r.system as System<GameAction>); // безопасно: `via` проверил, что действия этой системы несут её префикс
    }
  }
  return table;
}

const TABLE = buildRouteTable(ROUTES);

/** Префикс действия (до первой точки). */
export const prefixOf = (type: string): string => type.slice(0, Math.max(0, type.indexOf('.')));

/** Действие → своя система по префиксу типа; неизвестное — состояние без изменений. Системы друг друга не знают. */
export function route(state: GameState, action: GameAction): SystemResult {
  const type = (action as { type?: unknown } | null)?.type;
  const system = typeof type === 'string' ? TABLE.get(prefixOf(type)) : undefined;
  return system ? system(state, action) : { state, events: [] };
}
