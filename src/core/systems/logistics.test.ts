import { describe, it, expect } from 'vitest';
import { auctionById, countryById } from '../../data';
import { gameStateSchema } from '../../schemas/gameState';
import { createInitialState, type GameState } from '../state';
import { at, baseLot } from '../testing/bidKit';
import { financeSystem } from './finance';
import { logisticsSystem as ship, shippingFee } from './logistics';
import { withPurchase } from './finance.test';

const id = baseLot.id;
const russia = countryById.get('russia')!;
const FEE = auctionById.get(baseLot.hallId)!.transferFee + russia.freightFee;
const SHIP_MS = russia.baseShippingMinutes * 60_000;

const inGarage = (money = 3_000_000): GameState => financeSystem(withPurchase(money), { type: 'pay.purchase', lotId: id }).state;
const dispatch = (s: GameState, countryId = 'russia') => ship(s, { type: 'ship.dispatch', carId: id, countryId });
const tick = (s: GameState, ms: number) => ship(at(s, ms), { type: 'ship.tick' });

describe('отправка', () => {
  it('стоимость = перегон зала + фрахт страны', () => {
    expect(shippingFee(createInitialState('fee', 0), baseLot.hallId, 'russia')).toBe(FEE);
    expect(shippingFee(createInitialState('fee', 0), 'zzz', 'russia')).toBeNull();
    expect(shippingFee(createInitialState('fee', 0), baseLot.hallId, 'zzz')).toBeNull();
  });

  it('списывает плату, ставит таймер на время в пути', () => {
    const s = at(inGarage(), 7_000);
    const r = dispatch(s);
    expect(r.state.money).toBe(s.money - FEE);
    expect(r.state.garage[0]).toMatchObject({
      status: 'shipping',
      shipment: { countryId: 'russia', departedAtMs: 7_000, arrivesAtMs: 7_000 + SHIP_MS, fee: FEE },
    });
    expect(r.events).toEqual([{ type: 'money.changed', delta: -FEE }]);
  });

  it('не хватает денег на отправку — ничего', () => {
    const poor = { ...inGarage(), money: FEE - 1 };
    expect(dispatch(poor).state).toBe(poor);
  });

  it('нельзя отправить дважды, неизвестную машину или в неизвестную страну', () => {
    const sent = dispatch(inGarage()).state;
    expect(dispatch(sent).state).toBe(sent);
    const s = inGarage();
    expect(ship(s, { type: 'ship.dispatch', carId: 'nope', countryId: 'russia' }).state).toBe(s);
    expect(dispatch(s, 'atlantis').state).toBe(s);
  });

  it('страна доступна при достаточном ранге (условие берётся из данных; закрытые страны появятся с Этапом 3)', () => {
    expect(countryById.get('russia')!.requires).toEqual({ rank: 1 });
    expect(dispatch({ ...inGarage(), rank: 1 }).state.garage[0]!.status).toBe('shipping');
  });
});

describe('доставка по таймеру', () => {
  const sent = () => dispatch(at(inGarage(), 1_000)).state;
  const arrival = 1_000 + SHIP_MS;

  it('до прибытия ничего не меняется (то же состояние)', () => {
    const s = at(sent(), arrival - 1);
    expect(ship(s, { type: 'ship.tick' }).state).toBe(s);
  });

  it('в момент прибытия: статус arrived и событие ship.arrived', () => {
    const r = tick(sent(), arrival);
    expect(r.state.garage[0]!.status).toBe('arrived');
    expect(r.state.garage[0]!.shipment!.countryId).toBe('russia');
    expect(r.events).toEqual([{ type: 'ship.arrived', shipId: id }]);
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
