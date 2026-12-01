import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import type { GameState } from '../state';
import { at, baseLot } from '../testing/bidKit';
import { financeSystem } from './finance';
import { logisticsSystem as ship } from './logistics';
import { applyAction } from '../game';
import { withPurchase } from './finance.test';

const id = baseLot.id;
const DAY = balance.dayLengthMinutes * 60_000;
const c = balance.customs;
const inGarage = (seed: string, over: Partial<GameState> = {}): GameState => ({ ...financeSystem(withPurchase(5_000_000), { type: 'pay.purchase', lotId: id }).state, seed, ...over });
const sent = (s: GameState) => ship(s, { type: 'ship.dispatch', carId: id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state;
const arrive = (s: GameState) => ship(at(s, s.garage[0]!.shipment!.arrivesAtMs + 1), { type: 'ship.tick' });
const lawyer = (s: GameState): GameState => ({ ...s, rank: 3, staff: { ...s.staff, hired: [{ id: 'l', roleId: 'lawyer', traits: [], level: 1 } as never] } });

/** Seeds on which the car is held at customs (the roll is deterministic per seed and car). */
const seizedSeeds = Array.from({ length: 800 }, (_, i) => `cu${i}`).filter((seed) => arrive(sent(inGarage(seed))).state.garage[0]!.seized);

describe('арест на таможне', () => {
  it('случается примерно с шансом seizeChance; срок и штраф — по балансу', () => {
    const share = seizedSeeds.length / 800;
    expect(share).toBeGreaterThan(c.seizeChance * 0.5);
    expect(share).toBeLessThan(c.seizeChance * 1.6);
    const r = arrive(sent(inGarage(seizedSeeds[0]!)));
    const car = r.state.garage[0]!;
    const arrivedAt = car.shipment!.arrivesAtMs;
    expect(car.seized).toEqual({ untilMs: arrivedAt + c.holdDays * DAY, fine: Math.round(car.cost * c.fineShare) });
    expect(r.events).toContainEqual({ type: 'ship.seized', shipId: id, untilMs: car.seized!.untilMs, fine: car.seized!.fine });
  });

  it('юрист сокращает срок и штраф; таможенный кризис учащает аресты', () => {
    const seed = seizedSeeds[0]!;
    const plain = arrive(sent(inGarage(seed))).state.garage[0]!;
    const withLawyer = arrive(sent(lawyer(inGarage(seed)))).state.garage[0]!;
    expect(withLawyer.seized!.fine).toBe(Math.round(plain.cost * c.fineShare * c.lawyerMult));
    expect(withLawyer.seized!.untilMs - withLawyer.shipment!.arrivesAtMs).toBe(Math.round(c.holdDays * c.lawyerMult * DAY));
    const crisis = { active: [{ id: 'customs_crisis', startMs: 0, endMs: 1e12 }], generatedThroughDay: 1e6 };
    const more = Array.from({ length: 800 }, (_, i) => `cu${i}`).filter((sd) => arrive(sent(inGarage(sd, { events: crisis }))).state.garage[0]!.seized).length;
    expect(more).toBeGreaterThan(seizedSeeds.length * 1.5);
  });

  it('пока задержана — не продать и не отдать по заказу; срок вышел — отпускают бесплатно (в т. ч. офлайн)', () => {
    const s = arrive(sent(inGarage(seizedSeeds[0]!))).state;
    expect(applyAction(s, { type: 'sale.open', carId: id, dealerId: 'dealer_vadim' }).state.sales.offers[id]).toBeUndefined();
    const later = ship(at(s, s.garage[0]!.seized!.untilMs + 1), { type: 'ship.tick' });
    expect(later.state.garage[0]!.seized).toBeNull();
    expect(later.events).toContainEqual({ type: 'ship.released', shipId: id, paid: 0 });
    expect(later.state.money).toBe(s.money);
    expect(applyAction(later.state, { type: 'sale.open', carId: id, dealerId: 'dealer_vadim' }).state.sales.offers[id]).toBeDefined();
  });

  it('штраф: заплатил — машина свободна сразу; денег мало — ничего не меняется', () => {
    const s = arrive(sent(inGarage(seizedSeeds[0]!))).state;
    const fine = s.garage[0]!.seized!.fine;
    const r = ship(s, { type: 'ship.release', carId: id });
    expect(r.state.garage[0]!.seized).toBeNull();
    expect(s.money - r.state.money).toBe(fine);
    expect(r.events).toContainEqual({ type: 'ship.released', shipId: id, paid: fine });
    const poor = { ...s, money: fine - 1 };
    expect(ship(poor, { type: 'ship.release', carId: id }).state).toBe(poor);
  });
});
