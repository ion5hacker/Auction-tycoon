import { describe, expect, it } from 'vitest';
import { balance, carById, dealerById } from '../../data';
import type { GameEvent } from '../events';
import { applyAction } from '../game';
import { progressionSystem } from '../systems/progression';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { at, mkLot, QUIET, started } from '../testing/bidKit';
import { levelForXp, MAX_LEVEL, xpFor, xpProgress } from './xp';

const curve = balance.xpCurve;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('xp', 0), ...over });
const progress = (s: GameState, events: GameEvent[]) => progressionSystem(s, { type: 'progress.events', events });

describe('уровни по опыту', () => {
  it('границы: порог кривой — уже новый уровень, на единицу меньше — ещё нет', () => {
    expect(levelForXp(0)).toBe(1);
    curve.forEach((need, i) => {
      expect(levelForXp(need - 1), `before ${need}`).toBe(i + 1);
      expect(levelForXp(need), `at ${need}`).toBe(i + 2);
    });
    expect(levelForXp(1e9)).toBe(MAX_LEVEL);
  });
  it('кривая возрастает, а уровней хватает на выбор перков', () => {
    expect(curve.every((v, i) => i === 0 || v > curve[i - 1]!)).toBe(true);
    expect(MAX_LEVEL).toBeGreaterThanOrEqual(10);
  });
  it('xpProgress: от порога текущего уровня до следующего; на максимуме — без цели', () => {
    expect(xpProgress(0)).toEqual({ level: 1, from: 0, to: curve[0] });
    expect(xpProgress(curve[0]!)).toEqual({ level: 2, from: curve[0], to: curve[1] });
    expect(xpProgress(1e9)).toMatchObject({ level: MAX_LEVEL, to: null });
  });
});

describe('награды', () => {
  it('за выигранный лот и проданную машину; с прибылью больше; прочее ничего не даёт', () => {
    const r = balance.xpRewards;
    expect(xpFor({ type: 'lot.won', lotId: 'x', modelId: 'm', price: 1 })).toBe(r.lotWon);
    expect(xpFor({ type: 'car.sold', carId: 'x', dealerId: 'dealer_vadim', price: 2, profit: 1 })).toBe(r.carSold + r.profitableSale);
    expect(xpFor({ type: 'car.sold', carId: 'x', dealerId: 'dealer_vadim', price: 2, profit: -1 })).toBe(r.carSold);
    expect(xpFor({ type: 'money.changed', delta: 5 })).toBe(0);
  });
});

describe('система прогрессии', () => {
  it('начисляет опыт и повышает уровень с событием; несколько уровней за раз', () => {
    const r = progress(fresh(), [{ type: 'car.sold', carId: 'a', dealerId: 'dealer_vadim', price: 1, profit: 1 }, { type: 'car.sold', carId: 'b', dealerId: 'dealer_vadim', price: 1, profit: 1 }, { type: 'car.sold', carId: 'c', dealerId: 'dealer_vadim', price: 1, profit: 1 }]);
    const per = balance.xpRewards.carSold + balance.xpRewards.profitableSale;
    expect(r.state.xp).toBe(3 * per);
    expect(r.state.level).toBe(levelForXp(3 * per));
    expect(r.events.filter((e) => e.type === 'level.up').map((e) => (e as { level: number }).level)).toEqual(
      Array.from({ length: r.state.level - 1 }, (_, i) => i + 2),
    );
  });
  it('без наград состояние то же; уровень не падает', () => {
    const s = fresh();
    expect(progress(s, [{ type: 'money.changed', delta: 1 }]).state).toBe(s);
    expect(progress({ ...fresh(), level: 5 }, [{ type: 'lot.won', lotId: 'x', modelId: 'm', price: 1 }]).state.level).toBe(5);
  });
});

describe('через роутер: опыт за настоящие действия', () => {
  it('победа в торгах даёт опыт за лот', () => {
    const lot = mkLot({ ...QUIET, id: 'xp-0-1', number: 1 });
    const s = at(started(lot, 'xp', undefined, 250_000), 120_000);
    const r = applyAction(s, { type: 'bid.tick' });
    expect(r.events).toContainEqual({ type: 'lot.won', lotId: lot.id, modelId: lot.modelId, price: 200_000 });
    expect(r.state.xp).toBe(balance.xpRewards.lotWon);
  });
  it('продажа машины даёт опыт, прибыльная — с добавкой', () => {
    const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
    expect(carById.has(lot.modelId)).toBe(true);
    const car = (cost: number): Car => ({ id: lot.id, lot, price: 1, cost, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived', shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false } });
    const sell = (cost: number) => {
      let s = applyAction(fresh({ garage: [car(cost)] }), { type: 'sale.open', carId: lot.id, dealerId: dealerById.get('dealer_vadim')!.id }).state;
      s = applyAction(s, { type: 'sale.accept', carId: lot.id }).state;
      return s.xp;
    };
    expect(sell(1)).toBe(balance.xpRewards.carSold + balance.xpRewards.profitableSale);
    expect(sell(50_000_000)).toBe(balance.xpRewards.carSold);
  });
});
