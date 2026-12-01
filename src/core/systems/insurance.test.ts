import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { type GameState } from '../state';
import { at, baseLot } from '../testing/bidKit';
import { financeSystem } from './finance';
import { insurancePremium, logisticsSystem as ship } from './logistics';
import { shippingQuote } from '../logistics/quote';
import { withPurchase } from './finance.test';

const id = baseLot.id;
const ROUTE = { countryId: 'russia', portId: 'toyama', carrierId: 'kame_maru' };
const inGarage = (seed: string): GameState => ({ ...financeSystem(withPurchase(5_000_000), { type: 'pay.purchase', lotId: id }).state, seed });
const send = (s: GameState, insured: boolean) => ship(s, { type: 'ship.dispatch', carId: id, ...ROUTE, insured });
const arrive = (s: GameState) => ship(at(s, s.garage[0]!.shipment!.arrivesAtMs + 1), { type: 'ship.tick' });

/** A seed on which the car gets damaged in transit (the roll is deterministic per seed and car). */
function damagedSeed(): string {
  for (let i = 0; i < 500; i++) {
    const r = arrive(send(inGarage(`ins${i}`), false).state);
    if (r.events.some((e) => e.type === 'ship.damaged')) return `ins${i}`;
  }
  throw new Error('no damaging seed');
}

describe('страховка груза', () => {
  it('премия — доля полной стоимости машины, добавляется к оплате доставки и входит в fee', () => {
    const s = inGarage('ins');
    const cost = s.garage[0]!.cost;
    const quote = shippingQuote(s, { hallId: baseLot.hallId, ...ROUTE })!;
    const plain = send(s, false).state;
    const ins = send(s, true).state;
    expect(insurancePremium(cost)).toBe(Math.round(cost * balance.insurance.rate));
    expect(plain.money - ins.money).toBe(insurancePremium(cost));
    expect(ins.garage[0]!.shipment).toMatchObject({ insured: true, fee: quote.total + insurancePremium(cost) });
    expect(plain.garage[0]!.shipment!.insured).toBe(false);
  });

  it('повреждение в пути: застрахованному — выплата доли повреждения от стоимости; без страховки — ничего', () => {
    const seed = damagedSeed();
    const plain = arrive(send(inGarage(seed), false).state);
    const ins = arrive(send(inGarage(seed), true).state);
    const car = ins.state.garage[0]!;
    expect(car.damage).toBeGreaterThan(0);
    const payout = Math.round(car.cost * car.damage);
    expect(ins.events).toContainEqual({ type: 'ship.insured', shipId: id, amount: payout });
    expect(plain.events.some((e) => e.type === 'ship.insured')).toBe(false);
    // Same damage either way; the insured one got the payout (minus the premium paid earlier).
    expect(plain.state.garage[0]!.damage).toBe(car.damage);
    expect(ins.state.money - plain.state.money).toBe(payout - insurancePremium(car.cost));
  });
});
