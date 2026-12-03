import { describe, it, expect } from 'vitest';
import { achievementById, achievements, balance, carById, cars } from '../../data';
import { goalValue, legacyGoals } from '../achievements/progress';
import { collectedModels } from '../collection/info';
import { keepBlock } from '../collection/keep';
import { statMod } from '../effects';
import { applyAction } from '../game';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { achievementsSystem } from './achievements';

const ship = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false };
const car = (id: string, modelId = cars[0]!.id, o: Partial<Car> = {}): Car => ({
  id, lot: mkLot({ id, modelId, year: 2020, grade: '4' }), price: 1, cost: 900_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived', shipment: ship, ...o,
});
const world = (garage: Car[], over: Partial<GameState> = {}): GameState => ({ ...createInitialState('col', 0), garage, ...over });
const keep = (s: GameState, carId: string) => applyAction(s, { type: 'collection.keep', carId });

describe('гараж-коллекция', () => {
  it('прибывшая машина уходит со склада в коллекцию, событие `car.kept`', () => {
    const s = world([car('a'), car('b')]);
    const r = keep(s, 'a');
    expect(r.state.garage.map((c) => c.id)).toEqual(['b']);
    expect(r.state.collection.cars).toEqual([{ carId: 'a', modelId: cars[0]!.id, year: 2020, grade: '4', cost: 900_000, keptAtMs: 0 }]);
    expect(r.events).toContainEqual({ type: 'car.kept', carId: 'a', modelId: cars[0]!.id });
    expect(r.state.money).toBe(s.money);
  });
  it('нельзя: нет машины, не прибыла, задержана, в ремонте, идёт торг с дилером', () => {
    const s = world([
      car('ship', undefined, { status: 'shipping' }),
      car('seized', undefined, { seized: { untilMs: 9, fine: 1 } }),
      car('repair', undefined, { repair: { kind: 'damage', untilMs: 9 } }),
      car('offer'),
    ]);
    const withOffer = { ...s, sales: { ...s.sales, offers: { offer: { carId: 'offer' } as never } } };
    expect(keepBlock(withOffer, undefined)).toBe('none');
    for (const id of ['nope', 'ship', 'seized', 'repair', 'offer']) expect(keep(withOffer, id).state, id).toBe(withOffer);
    expect(keepBlock(withOffer, withOffer.garage[3])).toBe('offer');
  });
  it('бонус — за каждую разную модель (повтор не считается), не больше maxModels', () => {
    const per = balance.collection.perModel.find((e) => e.stat === 'salePrice')!.mod;
    let s = world(cars.map((m, i) => car(`c${i}`, m.id)).concat(car('dup', cars[0]!.id)));
    expect(statMod(s, 'salePrice')).toBe(1);
    s = keep(s, 'c0').state;
    s = keep(s, 'dup').state;
    expect(collectedModels(s)).toEqual([cars[0]!.id]);
    expect(statMod(s, 'salePrice')).toBeCloseTo(1 + per);
    for (let i = 1; i < cars.length; i++) s = keep(s, `c${i}`).state;
    expect(collectedModels(s)).toHaveLength(cars.length);
    expect(statMod(s, 'salePrice')).toBeCloseTo(1 + per * Math.min(cars.length, balance.collection.maxModels));
  });
});

describe('достижения и статистика', () => {
  const deal = (carId: string, modelId: string, countryId: string, profit: number) => ({
    carId, modelId, dealerId: 'dealer_vadim', countryId, soldAtMs: 0, salePrice: 1, currency: 'JPY', local: 1, rate: 1, fxEffect: 0, cost: 1, freight: 0, profit,
  });
  const sold = (s: GameState, d: ReturnType<typeof deal>) => {
    const st = { ...s, sales: { ...s.sales, journal: [d, ...s.sales.journal], stats: { deals: s.sales.stats.deals + 1, profit: s.sales.stats.profit + d.profit } } };
    return achievementsSystem(st, { type: 'achievement.events', events: [{ type: 'car.sold', carId: d.carId, dealerId: 'dealer_vadim', price: 1, profit: d.profit }] });
  };

  it('продажа: лучшая сделка, самая дорогая ошибка, модели и страны; первая сделка — достижение', () => {
    const m = cars.map((c) => c.id);
    let r = sold(world([]), deal('a', m[0]!, 'russia', 300_000));
    expect(r.events).toContainEqual({ type: 'achievement.unlocked', achievementId: 'first_deal' });
    r = sold(r.state, deal('b', m[1]!, 'mongolia', -200_000));
    r = sold(r.state, deal('c', m[0]!, 'russia', 1_200_000));
    r = sold(r.state, deal('d', m[2]!, 'russia', -50_000));
    const a = r.state.achievements;
    expect(a.best).toEqual({ carId: 'c', modelId: m[0], countryId: 'russia', profit: 1_200_000 });
    expect(a.worst).toEqual({ carId: 'b', modelId: m[1], countryId: 'mongolia', profit: -200_000 });
    expect(a.models).toEqual([m[0], m[1], m[2]]);
    expect(a.countries).toEqual(['russia', 'mongolia']);
    expect(a.done).toEqual(expect.arrayContaining(['first_deal', 'big_deal', 'two_countries']));
    expect(new Set(a.done).size).toBe(a.done.length);
  });
  it('выполненное не повторяется; без событий ничего не меняется', () => {
    const s = sold(world([]), deal('a', cars[0]!.id, 'russia', 1)).state;
    expect(achievementsSystem(s, { type: 'achievement.events', events: [] }).state).toBe(s);
    expect(achievementsSystem(s, { type: 'achievement.events', events: [{ type: 'money.changed', delta: 1 }] }).state).toBe(s);
  });
  it('показатели целей читаются из состояния', () => {
    const s = world([], { rank: 4, halls: { joined: ['a', 'b'] } });
    expect(goalValue(s, 'rank')).toBe(4);
    expect(goalValue(s, 'halls')).toBe(2);
    expect(goalValue({ ...s, rivals: { ...s.rivals, stats: { x: { wins: 0, spent: 0, taken: 0, beaten: 3, budget: 0 } } } }, 'rivalsBeaten')).toBe(3);
    for (const a of achievements) expect(goalValue(s, a.goal.kind), a.id).toBeGreaterThanOrEqual(0);
  });
  it('последняя цель наследия: `legacy.completed` и финальная сцена Гэна', () => {
    expect(legacyGoals().length).toBeGreaterThan(0);
    const target = (id: string) => achievementById.get(id)!.goal.target;
    const need = target('legacy_collection');
    const models = cars.map((c) => c.id).slice(0, need);
    const kept = models.slice(0, -1).map((modelId, i) => ({ carId: `k${i}`, modelId, year: 2020, grade: '4', cost: 1, keptAtMs: 0 }));
    const base = world([car('last', models.at(-1)!)], {
      rank: target('legacy_rank'),
      sales: { ...createInitialState('col', 0).sales, stats: { deals: target('legacy_deals'), profit: target('legacy_profit') } },
      collection: { cars: kept },
      rivals: { stats: { tanaka_trade: { wins: 0, spent: 0, taken: 0, beaten: target('legacy_rivals'), budget: 0 } }, day: 0, recent: [] },
    });
    const s = { ...base, achievements: { ...base.achievements, countries: Array.from({ length: target('legacy_world') }, (_, i) => `c${i}`) } };
    const r = keep(s, 'last');
    expect(r.events).toContainEqual({ type: 'legacy.completed' });
    expect(r.state.achievements.legacyDone).toBe(true);
    expect([...r.state.story.queue, ...r.state.story.seen]).toContain('gen_legacy');
    expect(keep({ ...r.state, garage: [car('again', models[0]!)] }, 'again').events).not.toContainEqual({ type: 'legacy.completed' });
    expect(carById.size).toBeGreaterThanOrEqual(need);
  });
});
