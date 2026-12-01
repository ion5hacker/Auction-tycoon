import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { mkLot } from '../testing/bidKit';
import { createInitialState, type GameState } from '../state';
import type { Car } from '../logistics/types';
import { applyAction } from '../game';
import { statMod, statMultiplier } from '../effects';
import { dealerBoard } from './board';

const s0 = createInitialState('bonus', 0);
const want = dealerBoard(s0).find((w) => w.dealerId === 'dealer_vadim')!;

function carFor(over: Partial<ReturnType<typeof mkLot>> = {}): Car {
  const lot = mkLot({ id: 'c1', modelId: want.modelId, year: want.minYear, grade: want.minGrade, hidden: { trueGrade: want.minGrade, hiddenDefects: [], fraud: null }, ...over });
  return {
    id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
    shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false },
  };
}
const ceilingOf = (car: Car): number => {
  const s: GameState = { ...s0, garage: [car] };
  return applyAction(s, { type: 'sale.open', carId: car.id, dealerId: 'dealer_vadim' }).state.sales.offers[car.id]!.ceiling;
};

describe('надбавка за машину под объявление', () => {
  it('эффект с дилером и пометкой «под объявление» действует только в такой области', () => {
    const fx = [{ stat: 'salePrice' as const, mod: 0.1, dealer: 'dealer_vadim', notice: true as const }];
    expect(statMultiplier(fx, 'salePrice', { country: 'russia' })).toBe(1);
    expect(statMultiplier(fx, 'salePrice', { country: 'russia', dealer: 'dealer_vadim' })).toBe(1);
    expect(statMultiplier(fx, 'salePrice', { country: 'russia', dealer: 'dealer_bat', fitsNotice: true })).toBe(1);
    expect(statMultiplier(fx, 'salePrice', { country: 'russia', dealer: 'dealer_vadim', fitsNotice: true })).toBeCloseTo(1.1);
  });

  it('в игре: у дилеров открытых стран надбавка balance.board.premium только для подходящей машины', () => {
    expect(balance.board.premium).toBe(0.1);
    expect(statMod(s0, 'salePrice', { country: 'russia', dealer: 'dealer_vadim', fitsNotice: true })).toBeCloseTo(1.1);
    expect(statMod(s0, 'salePrice', { country: 'russia', dealer: 'dealer_vadim' })).toBe(1);
  });

  it('показ дилеру: та же машина в день её объявления — предел ровно на 10% выше, чем в день без объявления', () => {
    const car = carFor({ marketPrice: 1_000_000 });
    const withNotice = ceilingOf(car);
    expect(withNotice).toBeGreaterThan(0);
    expect(withNotice / ceilingOfNoNotice(car)).toBeCloseTo(1.1, 2);
  });
});

/** Ceiling for the same car with the notice gone (another day's board does not ask for this model). */
function ceilingOfNoNotice(car: Car): number {
  for (let day = 1; day < 60; day++) {
    const s: GameState = { ...s0, garage: [car], clock: { ...s0.clock, gameMs: day * balance.dayLengthMinutes * 60_000 + 1 } };
    const w = dealerBoard(s).find((x) => x.dealerId === 'dealer_vadim')!;
    if (w.modelId === car.lot.modelId) continue;
    return applyAction({ ...s, rng: s0.rng }, { type: 'sale.open', carId: car.id, dealerId: 'dealer_vadim' }).state.sales.offers[car.id]!.ceiling;
  }
  throw new Error('no day without a notice for this model');
}
