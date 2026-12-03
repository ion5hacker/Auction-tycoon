import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../core/state';
import { applyAction, tickAll, type GameAction } from '../core/game';
import { playSmartDay, SMART_STRATEGY } from './smart';
import { parseSave } from '../save/codec';
import { Rng } from '../core/rng';
import { auctions, banks, branches, carriers, countries, dealers, furniture, perks, ports, staffRoles, story, warehouses } from '../data';
import { generateLots } from '../core/lots/generate';
import { gameDay } from '../core/day';

/**
 * «Обезьяна»: случайные действия игрока поверх живой игры — в том числе с несуществующими id и мусорными суммами
 * (отрицательные, дробные, NaN, бесконечность). Ни одно не должно ронять ядро, оставлять в состоянии нечисловые
 * значения или делать сейв, который схема не примет обратно.
 */
const GARBAGE = [0, -1, 1, 0.5, NaN, Infinity, -1e9, 1e15, 25_000, 1_000_000];

function randomAction(s: GameState, r: Rng): GameAction {
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r.float() * xs.length)]!;
  const id = (xs: readonly string[]): string => (r.float() < 0.1 || xs.length === 0 ? 'zzz' : pick(xs));
  const num = () => (r.float() < 0.3 ? pick(GARBAGE) : Math.round(r.float() * 50) * 25_000);
  const day = gameDay(s);
  const lots = auctions.flatMap((h) => [...generateLots(h, day, s.seed), ...generateLots(h, day + 1, s.seed)]);
  const lot = lots.length ? pick(lots) : null;
  const hallOf = (l: { hallId: string }) => auctions.find((h) => h.id === l.hallId)!;
  const cars = [...s.garage.map((c) => c.id), ...s.purchases.map((p) => p.lot.id)];
  const lotIds = [...lots.map((l) => l.id), ...s.bidding.sessions.map((x) => x.lot.id), ...Object.keys(s.bidding.results)];
  const staff = s.staff.hired.map((e) => e.id);
  const route = () => ({ countryId: id(countries.map((c) => c.id)), portId: id(ports.map((p) => p.id)), carrierId: id(carriers.map((c) => c.id)) });
  const kinds: (() => GameAction)[] = [
    () => (lot ? { type: 'bid.start', lot, hall: hallOf(lot) } : { type: 'bid.tick' }),
    () => ({ type: 'bid.place', lotId: id(lotIds) }),
    () => ({ type: 'bid.drop', lotId: id(lotIds) }),
    () => ({ type: 'bid.rejoin', lotId: id(lotIds) }),
    () => ({ type: 'neg.offer', lotId: id(lotIds), offer: num() }),
    () => ({ type: 'neg.accept', lotId: id(lotIds) }),
    () => ({ type: 'pay.purchase', lotId: id(s.purchases.map((p) => p.lot.id)) }),
    () => ({ type: 'ship.dispatch', carId: id(cars), ...route(), insured: r.float() < 0.5 }),
    () => ({ type: 'ship.release', carId: id(cars) }),
    () => ({ type: 'repair.start', carId: id(cars), kind: r.float() < 0.5 ? 'grade' : 'damage' }),
    () => ({ type: 'sale.open', carId: id(cars), dealerId: id(dealers.map((d) => d.id)) }),
    () => ({ type: 'sale.ask', carId: id(cars), price: num() }),
    () => ({ type: 'sale.accept', carId: id(cars) }),
    () => ({ type: 'collection.keep', carId: id(cars) }),
    () => ({ type: 'container.load', carId: id(cars), ...route() }),
    () => ({ type: 'container.unload', carId: id(cars) }),
    () => ({ type: 'container.send', containerId: id(s.containers.open.map((c) => c.id)) }),
    () => ({ type: 'order.fulfill', orderId: id(s.orders.open.map((o) => o.id)), carId: id(cars) }),
    () => ({ type: 'order.accept', orderId: id(s.orders.open.map((o) => o.id)) }),
    () => ({ type: 'hall.join', hallId: id(auctions.map((h) => h.id)) }),
    () => (lot ? { type: 'bidder.place', lot, limit: num() } : { type: 'bidder.tick' }),
    () => ({ type: 'bidder.cancel', lotId: id(lotIds) }),
    () => ({ type: 'loan.take', bankId: id(banks.map((b) => b.id)), amount: num() }),
    () => ({ type: 'loan.repay', loanId: id(s.loans.items.map((l) => l.id)), amount: num() }),
    () => ({ type: 'perk.buy', perkId: id(perks.map((p) => p.id)) }),
    () => ({ type: 'office.upgrade' }),
    () => ({ type: 'office.buy', furnitureId: id(furniture.map((f) => f.id)) }),
    () => ({ type: 'office.sell', furnitureId: id(furniture.map((f) => f.id)) }),
    () => ({ type: 'staff.hire', roleId: id(staffRoles.map((x) => x.id)) }),
    () => ({ type: 'staff.fire', employeeId: id(staff) }),
    () => ({ type: 'staff.train', employeeId: id(staff) }),
    () => ({ type: 'staff.rest', employeeId: id(staff) }),
    () => ({ type: 'branch.buy', branchId: id(branches.map((b) => b.id)) }),
    () => ({ type: 'branch.sell', branchId: id(branches.map((b) => b.id)) }),
    () => ({ type: 'fleet.buy', carrierId: id(carriers.map((c) => c.id)) }),
    () => ({ type: 'fleet.sell', carrierId: id(carriers.map((c) => c.id)) }),
    () => ({ type: 'warehouse.buy', warehouseId: id(warehouses.map((w) => w.id)) }),
    () => ({ type: 'warehouse.sell', warehouseId: id(warehouses.map((w) => w.id)) }),
    () => {
      const tl = lots.find((l) => hallOf(l).mode === 'tender') ?? lot;
      return tl ? { type: 'tender.bid', lot: tl, hall: hallOf(tl), amount: num() } : { type: 'tender.tick' };
    },
    () => ({ type: 'tender.cancel', lotId: id(lotIds) }),
    () => ({ type: 'tutorial.skip' }),
    () => ({ type: 'story.close', sceneId: id(story.map((x) => x.id)) }),
    () => ({ type: 'story.replay', sceneId: id(story.map((x) => x.id)) }),
  ];
  return pick(kinds)();
}

function nonFinite(v: unknown, path: string, out: string[]): void {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) out.push(path);
  } else if (Array.isArray(v)) v.forEach((x, i) => nonFinite(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) nonFinite(x, `${path}.${k}`, out);
}

function checkState(s: GameState): void {
  const bad: string[] = [];
  nonFinite(s, 's', bad);
  expect(bad).toEqual([]);
  expect(Number.isInteger(s.money)).toBe(true);
  const ids = [...s.garage.map((c) => c.id), ...s.collection.cars.map((c) => c.carId)];
  expect(new Set(ids).size).toBe(ids.length);
  const json = JSON.parse(JSON.stringify(s)) as GameState;
  expect(parseSave(json)).toEqual(json);
}

/** Разогрев: умный бот играет `days` дней (ранги, штат, страны), чтобы хаосу было что ломать. */
function warm(seed: string, days: number): GameState {
  let s = createInitialState(seed, 0);
  for (let d = 0; d < days; d++) s = playSmartDay(s, d, SMART_STRATEGY);
  return s;
}

describe('случайные действия не ломают игру', () => {
  for (const [seed, days] of [['monkey-1', 25], ['monkey-2', 55]] as const) {
    it(`${seed}: ${days} дней бота, потом 600 случайных действий`, () => {
      const r = Rng.from(seed);
      let s = warm(seed, days);
      const recent: string[] = [];
      for (let i = 0; i < 600; i++) {
        if (s.bankruptcy) s = warm(`${seed}-${i}`, 20); // банкрот замирает — дальше хаосу нечего проверять
        const a = randomAction(s, r);
        recent.push(JSON.stringify(a, (k, v) => (k === 'lot' || k === 'hall' ? (v as { id: string }).id : v)));
        try {
          s = applyAction(s, a).state;
          if (r.float() < 0.3) s = tickAll({ ...s, clock: { ...s.clock, gameMs: s.clock.gameMs + Math.floor(r.float() * 120_000) } }).state;
          checkState(s);
        } catch (err) {
          throw new Error(`step ${i}: ${(err as Error).message.slice(0, 800)}\nlast actions:\n${recent.slice(-5).join('\n')}`);
        }
      }
    }, 60_000);
  }
});
