import { describe, it, expect } from 'vitest';
import { tutorial } from '../../data';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { currentTutorialStep } from './steps';

const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('tut', 0), ...over });
const lot = mkLot({ id: 'c1' });
const car = (over: Partial<Car> = {}): Car => ({ id: 'c1', lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, status: 'shipping', shipment: undefined, ...over } as Car);
const shipment = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false };
const id = (s: GameState) => currentTutorialStep(s)?.id ?? null;

describe('обучение первой машины', () => {
  it('шаги в данных идут в порядке игры, все условия известны коду', () => {
    expect(tutorial.map((s) => s.id)).toEqual(['first_bid', 'win_lot', 'pay_lot', 'ship_car', 'wait_ship', 'sell_car']);
  });
  it('начинается с первой ставки', () => expect(id(fresh())).toBe('first_bid'));
  it('идёт по состоянию: торги → выигрыш → оплата → отправка → ожидание → продажа', () => {
    expect(id(fresh({ bidding: { sessions: [{}] as never, results: {} } }))).toBe('win_lot');
    expect(id(fresh({ bidding: { sessions: [], results: { a: { status: 'lost' } as never } } }))).toBe('win_lot');
    expect(id(fresh({ purchases: [{}] as never }))).toBe('pay_lot');
    expect(id(fresh({ garage: [car({ status: 'stored' as never })] }))).toBe('ship_car');
    expect(id(fresh({ garage: [car({ shipment })] }))).toBe('wait_ship');
    expect(id(fresh({ garage: [car({ shipment, status: 'arrived' })] }))).toBe('sell_car');
  });
  it('после первой сделки обучение закончено', () => {
    expect(id(fresh({ sales: { offers: {}, journal: [], stats: { deals: 1, profit: 0 } } }))).toBeNull();
  });
  it('пропуск: действие один раз, дальше ничего не меняется; шагов больше нет', () => {
    const r = applyAction(fresh(), { type: 'tutorial.skip' });
    expect(r.state.tutorial.skipped).toBe(true);
    expect(id(r.state)).toBeNull();
    expect(applyAction(r.state, { type: 'tutorial.skip' }).state).toBe(r.state);
  });

  it('пройденный шаг не возвращается, когда старые итоги торгов удалены (запоминается достигнутый шаг)', () => {
    const lost = fresh({ bidding: { sessions: [], results: { a: { status: 'lost', by: 'player', price: 1, leader: 'npc1', endedAtMs: 0 } } } });
    expect(id(lost)).toBe('win_lot');
    const ticked = tickAll(lost).state;
    // Через пару дней итог проигранного лота удалён (bid.prune): по состоянию торгов «первой ставки» как будто не было.
    const pruned = { ...ticked, bidding: { sessions: [], results: {} } };
    expect(id(pruned)).toBe('win_lot');
  });
});

