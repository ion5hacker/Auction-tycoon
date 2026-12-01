import { describe, it, expect } from 'vitest';
import { auctionById, carrierById, countryById } from '../../data';
import { gameStateSchema } from '../../schemas/gameState';
import { balance, portById } from '../../data';
import { createInitialState, type GameState } from '../state';
import { at, baseLot } from '../testing/bidKit';
import { financeSystem } from './finance';
import { logisticsSystem as ship } from './logistics';
import { cheapestRoute, nextDeparture, routeOptions, shippingQuote } from '../logistics/quote';
import { withPurchase } from './finance.test';

const id = baseLot.id;
const russia = countryById.get('russia')!;
const ROUTE = { hallId: baseLot.hallId, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' };
const QUOTE = shippingQuote(createInitialState('fee', 0), ROUTE)!;
const FEE = QUOTE.total;
const SHIP_MS = QUOTE.travelMs;

const inGarage = (money = 3_000_000): GameState => financeSystem(withPurchase(money), { type: 'pay.purchase', lotId: id }).state;
const dispatch = (s: GameState, countryId = 'russia') => ship(s, { type: 'ship.dispatch', carId: id, countryId, portId: ROUTE.portId, carrierId: ROUTE.carrierId });
const tick = (s: GameState, ms: number) => ship(at(s, ms), { type: 'ship.tick' });

describe('отправка', () => {
  it('смета = перегон (база + км × тариф) + портовый сбор + фрахт страны × перевозчик', () => {
    const hall = auctionById.get(baseLot.hallId)!;
    const port = portById.get('toyama')!;
    const km = Math.round(Math.hypot(hall.pos.x - port.pos.x, hall.pos.y - port.pos.y));
    expect(QUOTE).toMatchObject({ distanceKm: km, transfer: Math.round(hall.transferBase + km * balance.logistics.transferPerKm), portFee: port.portFee, freight: russia.freightFee });
    expect(FEE).toBe(QUOTE.transfer + QUOTE.portFee + QUOTE.freight);
    expect(SHIP_MS).toBe(russia.baseShippingMinutes * 60_000);
  });
  it('перевозчик меняет цену и время: экспресс дороже и быстрее, эконом дешевле и медленнее', () => {
    const s = createInitialState('fee', 0);
    const q = (carrierId: string) => shippingQuote(s, { ...ROUTE, carrierId })!;
    expect(q('hayate_express').freight).toBeGreaterThan(q('tokai_line').freight);
    expect(q('hayate_express').travelMs).toBeLessThan(q('tokai_line').travelMs);
    expect(q('kame_maru').freight).toBeLessThan(q('tokai_line').freight);
    expect(q('kame_maru').travelMs).toBeGreaterThan(q('tokai_line').travelMs);
  });
  it('порт меняет перегон и сбор: у каждого свой маршрут', () => {
    const s = createInitialState('fee', 0);
    const totals = russia.ports.map((portId) => shippingQuote(s, { ...ROUTE, portId })!.total);
    expect(new Set(totals).size).toBeGreaterThan(1);
  });
  it('недопустимый маршрут — null: нет зала/страны/порта/перевозчика, порт не обслуживает страну, перевозчик не ходит из порта', () => {
    const s = createInitialState('fee', 0);
    for (const bad of [{ hallId: 'zzz' }, { countryId: 'zzz' }, { portId: 'zzz' }, { carrierId: 'zzz' }, { portId: 'osaka' }, { portId: 'fushiki', carrierId: 'hayate_express' }]) {
      expect(shippingQuote(s, { ...ROUTE, ...bad }), JSON.stringify(bad)).toBeNull();
    }
  });
  it('допустимые маршруты страны и самый дешёвый из них', () => {
    const s = createInitialState('fee', 0);
    const opts = routeOptions('russia');
    expect(opts.length).toBeGreaterThan(3);
    for (const o of opts) expect(shippingQuote(s, { hallId: baseLot.hallId, countryId: 'russia', ...o }), JSON.stringify(o)).not.toBeNull();
    const best = cheapestRoute(s, baseLot.hallId, 'russia')!;
    for (const o of opts) expect(shippingQuote(s, { hallId: baseLot.hallId, countryId: 'russia', ...o })!.total).toBeGreaterThanOrEqual(best.quote.total);
    expect(cheapestRoute(s, baseLot.hallId, 'zzz')).toBeNull();
  });
  it('нельзя отправить недопустимым маршрутом; рейс запоминает порт и перевозчика', () => {
    const s = inGarage();
    const bad = ship(s, { type: 'ship.dispatch', carId: id, countryId: 'russia', portId: 'osaka', carrierId: 'tokai_line' });
    expect(bad.state).toBe(s);
    const ok = ship(s, { type: 'ship.dispatch', carId: id, countryId: 'russia', portId: 'niigata', carrierId: 'kame_maru' });
    expect(ok.state.garage[0]!.shipment).toMatchObject({ portId: 'niigata', carrierId: 'kame_maru' });
  });

  it('списывает плату, ставит таймер на время в пути', () => {
    const s = at(inGarage(), 7_000);
    const r = dispatch(s);
    expect(r.state.money).toBe(s.money - FEE);
    const departs = nextDeparture(carrierById.get('tokai_line')!.departEveryMinutes, 7_000); // ближайший рейс
    expect(departs).toBeGreaterThan(7_000);
    expect(r.state.garage[0]).toMatchObject({
      status: 'shipping',
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: departs, arrivesAtMs: departs + SHIP_MS, fee: FEE },
    });
    expect(r.events).toEqual([{ type: 'money.changed', delta: -FEE }, { type: 'ship.sent', carId: r.state.garage[0]!.id, countryId: 'russia' }]);
  });

  it('не хватает денег на отправку — ничего', () => {
    const poor = { ...inGarage(), money: FEE - 1 };
    expect(dispatch(poor).state).toBe(poor);
  });

  it('нельзя отправить дважды, неизвестную машину или в неизвестную страну', () => {
    const sent = dispatch(inGarage()).state;
    expect(dispatch(sent).state).toBe(sent);
    const s = inGarage();
    expect(ship(s, { type: 'ship.dispatch', carId: 'nope', countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state).toBe(s);
    expect(dispatch(s, 'atlantis').state).toBe(s);
  });

  it('страна доступна при достаточном ранге (условие берётся из данных; закрытые страны появятся с Этапом 3)', () => {
    expect(countryById.get('russia')!.requires).toEqual({ rank: 1 });
    expect(dispatch({ ...inGarage(), rank: 1 }).state.garage[0]!.status).toBe('shipping');
  });
});

describe('доставка по таймеру', () => {
  const sent = () => dispatch(at(inGarage(), 1_000)).state;
  const arrival = nextDeparture(carrierById.get('tokai_line')!.departEveryMinutes, 1_000) + SHIP_MS;

  it('до прибытия ничего не меняется (то же состояние)', () => {
    const s = at(sent(), arrival - 1);
    expect(ship(s, { type: 'ship.tick' }).state).toBe(s);
  });

  it('в момент прибытия: статус arrived и событие ship.arrived', () => {
    const r = tick(sent(), arrival);
    expect(r.state.garage[0]!.status).toBe('arrived');
    expect(r.state.garage[0]!.shipment!.countryId).toBe('russia');
    expect(r.events.filter((e) => e.type === 'ship.arrived')).toEqual([{ type: 'ship.arrived', shipId: id }]);
    expect(tick(r.state, arrival + 10).events).toEqual([]); // событие один раз
  });

  it('офлайн: один тик через часы после отправки доставляет сразу', () => {
    expect(tick(sent(), arrival + 6 * 3_600_000).state.garage[0]!.status).toBe('arrived');
  });

  it('машина на складе тик не затрагивает', () => {
    const s = inGarage();
    expect(tick(s, 10 * 3_600_000).state.garage[0]!.status).toBe('in_garage');
  });

  it('состояние в пути и прибывшее проходят схему сейва', () => {
    for (const s of [sent(), tick(sent(), arrival).state]) {
      expect(gameStateSchema.safeParse(JSON.parse(JSON.stringify(s))).success).toBe(true);
    }
  });

  it('мусорное действие — без изменений', () => {
    const s = inGarage();
    expect(ship(s, null as never).state).toBe(s);
  });
});
