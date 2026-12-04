import { describe, expect, it } from 'vitest';
import { auctions, balance, staffRoleById } from '../../data';
import { dayStartMs } from '../day';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { shippingQuote } from '../logistics/quote';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { containerFreight, containerOf, containerQuote, containerSlots, fullContainerCost, loadBlock } from './info';
import { waitingCars } from '../crew/containers';

const cfg = balance.container;
const route = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' };
const hallId = auctions[0]!.id;
const car = (id: string, o: Partial<Car> = {}): Car => ({
  id, lot: mkLot({ id, hallId, modelId: 'tomowa_hybria', year: 2021, grade: '4', marketPrice: 1_500_000 }), price: 1, cost: 600_000, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null, ...o,
});
const world = (garage: Car[], over: Partial<GameState> = {}): GameState => {
  const s = createInitialState('ct', 0);
  return { ...s, rank: 3, money: 50_000_000, garage, clock: { ...s.clock, gameMs: 1 }, ...over };
};
const load = (s: GameState, carId: string, r = route) => applyAction(s, { type: 'container.load', carId, ...r });
const loadAll = (s: GameState, ids: string[]) => ids.reduce((st, id) => load(st, id).state, s);
const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);

describe('цена контейнера', () => {
  it('полный — дешевле ро-ро за машину; неполный на две машины — дороже', () => {
    const s = world([car('a')]);
    const roro = shippingQuote(s, { hallId, ...route })!;
    const full = fullContainerCost(s, s.garage[0]!, route)!;
    expect(full).toBeLessThan(roro.total);
    expect(full).toBe(roro.transfer + roro.portFee + Math.round((roro.freight * cfg.slots * cfg.freightShare) / cfg.slots));
    const two = loadAll(world(ids(2).map((id) => car(id))), ids(2));
    const q = containerQuote(two, two.containers.open[0]!)!;
    expect(q.cars[0]!.fee + q.cars[1]!.fee).toBeGreaterThan(2 * roro.total);
    expect(q.cars.reduce((s2, r) => s2 + r.fee, 0)).toBe(2 * (roro.transfer + roro.portFee) + q.freight); // доли фрахта складываются в фрахт контейнера
  });
  it('перк «плотная погрузка» добавляет место', () => {
    expect(containerSlots(world([]))).toBe(cfg.slots);
    expect(containerSlots(world([], { perks: { owned: ['container_pro'] } }))).toBe(cfg.slots + 1);
  });
  it('плотная погрузка: контейнер стоит как прежде, а машин в нём больше — за машину дешевле', () => {
    const plain = world([car('a')]);
    const packed = world([car('a')], { perks: { owned: ['container_pro'] } });
    expect(containerFreight(packed, packed.garage[0]!, route)).toBe(containerFreight(plain, plain.garage[0]!, route));
    expect(fullContainerCost(packed, packed.garage[0]!, route)!).toBeLessThan(fullContainerCost(plain, plain.garage[0]!, route)!);
  });
});

describe('сборка и отправка', () => {
  it('машины ложатся в один контейнер маршрута; набрался — уходит сам, все машины в рейсе, событие `container.sent`', () => {
    const n = cfg.slots;
    let s = loadAll(world(ids(n).map((id) => car(id))), ids(n - 1));
    expect(s.containers.open).toHaveLength(1);
    expect(s.containers.open[0]!.carIds).toEqual(ids(n - 1));
    expect(s.garage.every((c) => c.status === 'in_garage')).toBe(true);
    const before = s.money;
    const r = load(s, ids(n)[n - 1]!);
    s = r.state;
    expect(s.containers.open).toHaveLength(0);
    expect(s.garage.every((c) => c.status === 'shipping' && c.shipment?.portId === 'toyama')).toBe(true);
    expect(r.events).toContainEqual({ type: 'container.sent', containerId: 'ct1', countryId: 'russia', cars: n, full: true });
    const paid = s.garage.reduce((sum, c) => sum + c.shipment!.fee, 0);
    expect(s.money).toBe(before - paid);
    expect(new Set(s.garage.map((c) => c.shipment!.arrivesAtMs)).size).toBe(1); // одним рейсом
  });
  it('другой маршрут — другой контейнер; выгрузить машину; пустой контейнер исчезает', () => {
    let s = load(world([car('a'), car('b')]), 'a').state;
    s = load(s, 'b', { ...route, portId: 'niigata' }).state;
    expect(s.containers.open).toHaveLength(2);
    s = applyAction(s, { type: 'container.unload', carId: 'a' }).state;
    expect(s.containers.open.map((c) => c.portId)).toEqual(['niigata']);
    expect(containerOf(s, 'a')).toBeNull();
  });
  it('отправить неполным: фрахт за весь контейнер, набежавшее хранение платится', () => {
    const days = balance.storage.freeDays + 2;
    let s = loadAll(world(ids(2).map((id) => car(id, { idleSinceMs: 0 }))), ids(2));
    s = { ...s, clock: { ...s.clock, gameMs: days * dayStartMs(1) } };
    const q = containerQuote(s, s.containers.open[0]!)!;
    expect(q.cars.every((c) => c.storage === 2 * balance.storage.japanPerDay)).toBe(true);
    const r = applyAction(s, { type: 'container.send', containerId: s.containers.open[0]!.id });
    expect(r.state.money).toBe(s.money - q.total);
    expect(r.state.garage.map((c) => c.shipment?.storage)).toEqual([2 * balance.storage.japanPerDay, 2 * balance.storage.japanPerDay]);
    expect(r.events).toContainEqual({ type: 'container.sent', containerId: 'ct1', countryId: 'russia', cars: 2, full: false });
  });
  it('нет денег — контейнер не уходит; полный ждёт команды', () => {
    const n = cfg.slots;
    const s = loadAll(world(ids(n).map((id) => car(id)), { money: 0 }), ids(n));
    expect(s.containers.open[0]!.carIds).toHaveLength(n);
    expect(applyAction(s, { type: 'container.send', containerId: 'ct1' }).state).toBe(s);
  });
  it('нельзя: ранг ниже, машина в пути, в ремонте, уже в контейнере, своё судно; машину в контейнере не отправить ро-ро и не ремонтировать', () => {
    expect(loadBlock(world([car('a')], { rank: 1 }), 'a', route)).toBe('locked');
    expect(loadBlock(world([car('a', { status: 'arrived' })]), 'a', route)).toBe('busy');
    expect(loadBlock(world([car('a', { repair: { kind: 'grade', untilMs: 9 } })]), 'a', route)).toBe('busy');
    expect(loadBlock(world([car('a')]), 'a', { ...route, countryId: 'kenya' })).toBe('country');
    const s = load(world([car('a')]), 'a').state;
    expect(loadBlock(s, 'a', route)).toBe('busy');
    expect(applyAction(s, { type: 'ship.dispatch', carId: 'a', ...route }).state).toBe(s);
    expect(applyAction(s, { type: 'repair.start', carId: 'a', kind: 'grade' }).state).toBe(s);
  });
});

describe('логист и контейнеры', () => {
  const crewWorld = (garage: Car[]) => {
    const s = world(garage, { rank: 4, office: { level: 3, furniture: [], paidThroughDay: -1 }, events: { active: [], generatedThroughDay: 100_000 }, rivals: { stats: {}, day: 100_000, recent: [] } });
    const t = { ...s, clock: { ...s.clock, gameMs: dayStartMs(0) + 1 }, staff: { ...s.staff, paidThroughDay: 100_000 }, fx: { ...s.fx, paidThroughDay: 100_000 } };
    return applyAction(t, { type: 'staff.hire', roleId: 'logistician' }).state;
  };
  it('несколько машин в одну страну — в контейнер; одна машина — ро-ро сразу', () => {
    expect(staffRoleById.get('logistician')?.work).toBeDefined();
    const one = tickAll(crewWorld([car('solo')])).state;
    expect(one.garage[0]!.status).toBe('shipping');
    expect(one.containers.open).toHaveLength(0);
    const many = tickAll(crewWorld(ids(3).map((id) => car(id)))).state;
    expect(many.containers.open).toHaveLength(1);
    expect(waitingCars(many)).toHaveLength(0);
  });
  it('неполный контейнер логист отправляет, когда кончились бесплатные дни', () => {
    const s = tickAll(crewWorld(ids(2).map((id) => car(id)))).state;
    expect(s.containers.open).toHaveLength(1);
    const later = tickAll({ ...s, clock: { ...s.clock, gameMs: s.containers.open[0]!.openedAtMs + balance.storage.freeDays * dayStartMs(1) } }).state;
    expect(later.containers.open).toHaveLength(0);
    expect(later.garage.every((c) => c.status === 'shipping')).toBe(true);
  });
});
