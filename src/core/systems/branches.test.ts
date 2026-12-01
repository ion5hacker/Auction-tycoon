import { describe, it, expect } from 'vitest';
import { balance, branchById, branches, countryById, dealerById } from '../../data';
import { dealerPayDelayMs, trustOf } from '../dealers/trust';
import { statMod } from '../effects';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { daySummary } from '../ledger';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { branchRentPerDay, hasBranchIn } from '../branches/info';
import { buyBlock } from './branches';

const DAY = balance.dayLengthMinutes * 60_000;
const ru = branchById.get('branch_russia')!;
const mn = branchById.get('branch_mongolia')!;
const lawyer = { id: 'l', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null};
const fresh = (over: Partial<GameState> = {}): GameState => ({
  ...createInitialState('br', 0), money: 200_000_000, rank: 5, events: { active: [], generatedThroughDay: 100_000 },
  staff: { hired: [lawyer], hiredTotal: 1, paidThroughDay: 100_000, load: { day: -1, lots: 0, overdue: 0 } }, ...over, // зарплата юриста не мешает проверкам аренды
});
const at = (s: GameState, d: number, frac = 0.5): GameState => ({ ...s, clock: { ...s.clock, gameMs: (d + frac) * DAY } });
const open = (s: GameState, id = ru.id) => applyAction(s, { type: 'branch.buy', branchId: id });

describe('данные филиалов', () => {
  it('по филиалу на страну; страны существуют; бонусы дилерам; нужны ранг 5 и юрист', () => {
    expect(new Set(branches.map((b) => b.countryId)).size).toBe(branches.length);
    for (const b of branches) {
      expect(countryById.has(b.countryId), b.id).toBe(true);
      expect(b.requires.rank).toBe(5);
      expect(b.requires.staff).toEqual(['lawyer']);
      expect(b.effects.map((e) => e.stat)).toEqual(expect.arrayContaining(['salePrice', 'trustGain', 'payDelay']));
    }
  });
});

describe('открытие и закрытие', () => {
  it('нужны ранг, юрист, открытая страна и деньги; открытие списывает цену и пишет в книгу', () => {
    expect(buyBlock(fresh({ rank: 4 }), ru.id)).toBe('locked');
    expect(buyBlock(fresh({ staff: { hired: [], hiredTotal: 0, paidThroughDay: 0, load: { day: -1, lots: 0, overdue: 0 } } }), ru.id)).toBe('locked');
    expect(buyBlock(fresh({ rank: 5 }), 'branch_usa')).toBe('locked'); // страна США закрыта рангом 6
    expect(buyBlock(fresh({ money: ru.buyCost - 1 }), ru.id)).toBe('funds');
    expect(buyBlock(fresh(), 'nope')).toBe('unknown');
    const s0 = fresh();
    const r = open(s0);
    expect(r.state.branches.owned).toEqual([ru.id]);
    expect(r.state.money).toBe(s0.money - ru.buyCost);
    expect(daySummary(r.state.ledger, 0).office).toBe(ru.buyCost);
    expect(r.events).toContainEqual({ type: 'branch.opened', branchId: ru.id });
    expect(open(r.state).state).toBe(r.state);
    expect(hasBranchIn(r.state, 'russia')).toBe(true);
    expect(hasBranchIn(r.state, 'mongolia')).toBe(false);
  });
  it('закрытие возвращает долю цены', () => {
    const o = open(fresh()).state;
    const r = applyAction(o, { type: 'branch.sell', branchId: ru.id });
    expect(r.state.branches.owned).toEqual([]);
    expect(r.state.money).toBe(o.money + Math.round(ru.buyCost * balance.office.refundShare));
  });
});

describe('аренда', () => {
  it('каждый игровой день и офлайн; в день открытия нет; нет денег — филиал закрывается', () => {
    const o = open(at(fresh(), 3)).state;
    expect(tickAll(at(o, 3, 0.9)).state.money).toBe(o.money);
    const later = tickAll(at(o, 6)).state;
    expect(later.money).toBe(o.money - 3 * ru.rentPerDay);
    expect(branchRentPerDay(o)).toBe(ru.rentPerDay);
    const broke = tickAll({ ...at(o, 5), money: 0 });
    expect(broke.state.branches.owned).toEqual([]);
    expect(broke.events).toContainEqual({ type: 'branch.closed', branchId: ru.id, reason: 'unpaid' });
  });
  it('без филиалов тик состояния не меняет', () => {
    const s = at(fresh(), 8);
    expect(tickAll(s).state.branches).toBe(s.branches);
  });
});

describe('бонусы только дилерам своей страны', () => {
  const s = open(fresh()).state;
  it('эффекты действуют в стране филиала и не видны общим запросам и чужим странам', () => {
    expect(statMod(s, 'salePrice', { country: 'russia' })).toBeCloseTo(1.03);
    expect(statMod(s, 'trustGain', { country: 'russia' })).toBeCloseTo(1.5);
    expect(statMod(s, 'payDelay', { country: 'russia' })).toBeCloseTo(0.7);
    expect(statMod(s, 'salePrice', { country: 'mongolia' })).toBe(1);
    expect(statMod(s, 'salePrice')).toBe(1);
  });
  it('задержка оплаты бат-дилера Монголии сокращается только с монгольским филиалом', () => {
    const bat = dealerById.get('dealer_bat')!;
    const base = dealerPayDelayMs(fresh(), bat);
    expect(base).toBeGreaterThan(0);
    expect(dealerPayDelayMs(open(fresh(), mn.id).state, bat)).toBe(Math.round(base * 0.7));
    expect(dealerPayDelayMs(s, bat)).toBe(base);
  });
  it('сделка в стране филиала: доверие растёт на 50% быстрее, цена выше', () => {
    const lot = mkLot({ id: 'c1', modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 900_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
    const car: Car = { id: 'c1', lot, price: 1, cost: 500_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived', shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 50_000, insured: false } };
    const sell = (st: GameState) => {
      const o = applyAction({ ...st, garage: [car] }, { type: 'sale.open', carId: 'c1', dealerId: 'dealer_vadim' }).state;
      return { o, r: applyAction(o, { type: 'sale.accept', carId: 'c1' }) };
    };
    const plain = sell(fresh());
    const mine = sell(s);
    const gain = (x: ReturnType<typeof sell>) => trustOf(x.r.state, 'dealer_vadim');
    expect(gain(plain)).toBe(balance.trust.gainPerSale);
    expect(gain(mine)).toBe(Math.round(balance.trust.gainPerSale * 1.5));
    expect(mine.o.sales.offers.c1!.offer).toBeGreaterThanOrEqual(plain.o.sales.offers.c1!.offer);
  });
});
