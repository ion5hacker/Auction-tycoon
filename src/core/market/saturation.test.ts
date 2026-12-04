import { describe, expect, it } from 'vitest';
import { balance, worldEventById } from '../../data';
import { createInitialState, type GameState } from '../state';
import { statMultiplier } from '../effects';
import { storyTick } from '../story/queue';
import { addToMarket, marketStock, saturationAhead, saturationFactor, worstSaturation } from './saturation';

const cfg = balance.market.saturation;
const DAY = balance.dayLengthMinutes * 60_000;
const s0 = createInitialState('sat', 0);
const atDay = (s: GameState, d: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: d * DAY + 1 } });
const sell = (s: GameState, n: number, model = 'tomowa_ravo', country = 'russia'): GameState => {
  for (let i = 0; i < n; i++) s = addToMarket(s, country, model);
  return s;
};

describe('насыщение рынка', () => {
  it('серия продаж снижает цену модели в стране на шаг за машину; другие модели и страны не задеты', () => {
    const s = sell(s0, 3);
    expect(marketStock(s, 'russia', 'tomowa_ravo')).toBeCloseTo(3);
    expect(saturationFactor(s, 'russia', 'tomowa_ravo')).toBeCloseTo(1 - 3 * cfg.step);
    expect(saturationFactor(s, 'russia', 'nisun_notey')).toBe(1);
    expect(saturationFactor(s, 'mongolia', 'tomowa_ravo')).toBe(1);
  });

  it('не ниже пола, сколько ни завози', () => {
    expect(saturationFactor(sell(s0, 200), 'russia', 'tomowa_ravo')).toBe(cfg.floor);
  });

  it('тает со временем экспоненциально — в том числе за офлайн (без тиков)', () => {
    const s = sell(s0, 5);
    expect(marketStock(atDay(s, 1), 'russia', 'tomowa_ravo')).toBeCloseTo(5 * (1 - cfg.decayPerDay));
    expect(marketStock(atDay(s, 3), 'russia', 'tomowa_ravo')).toBeCloseTo(5 * (1 - cfg.decayPerDay) ** 3);
    expect(saturationFactor(atDay(s, 30), 'russia', 'tomowa_ravo')).toBeGreaterThan(0.999);
  });

  it('новая продажа сначала дотаивает старый запас; почти растаявшие записи удаляются', () => {
    let s = sell(s0, 2, 'nisun_notey');
    s = sell(atDay(s, 2), 1);
    expect(s.market.stock['russia:tomowa_ravo']).toEqual({ v: 1, day: 2 });
    expect(s.market.stock['russia:nisun_notey']!.v).toBeCloseTo(2 * (1 - cfg.decayPerDay) ** 2);
    const later = sell(atDay(s, 40), 1, 'hondai_fitto');
    expect(Object.keys(later.market.stock)).toEqual(['russia:hondai_fitto']);
  });

  it('«впереди»: свои непроданные машины модели считаются как будущий завоз', () => {
    const car = { id: 'c', lot: { modelId: 'tomowa_ravo' }, status: 'in_garage' } as unknown as GameState['garage'][number];
    const s = { ...s0, garage: [car, { ...car, id: 'd' }] };
    expect(saturationAhead(s, 'russia', 'tomowa_ravo')).toBeCloseTo(1 - 2 * cfg.step);
    expect(saturationFactor(s, 'russia', 'tomowa_ravo')).toBe(1);
  });

  it('сцена Гэна — когда цена какой-то модели просела на 10% и больше', () => {
    const base = { ...s0, story: { seen: ['prologue', 'tutorial_first_bid'], queue: [], postcardDay: null } };
    const few = sell(base, 2);
    expect(worstSaturation(few)).toBeGreaterThan(0.9);
    expect(storyTick(few).story.queue).not.toContain('market_saturated');
    const many = sell(base, Math.ceil(0.1 / cfg.step));
    expect(storyTick(many).story.queue).toContain('market_saturated');
  });
});

describe('тренды рынка (мировые события)', () => {
  it('эффект с классом и страной действует только на этот класс в этой стране', () => {
    const fx = worldEventById.get('suv_hype_mongolia')!.effects!;
    expect(statMultiplier(fx, 'salePrice', { country: 'mongolia', carClass: 'suv' })).toBeCloseTo(1.12);
    expect(statMultiplier(fx, 'salePrice', { country: 'mongolia', carClass: 'hatch' })).toBe(1);
    expect(statMultiplier(fx, 'salePrice', { country: 'russia', carClass: 'suv' })).toBe(1);
    const glut = worldEventById.get('hatch_glut')!.effects!;
    expect(statMultiplier(glut, 'salePrice', { country: 'russia', carClass: 'hatch' })).toBeCloseTo(0.92);
    expect(statMultiplier(glut, 'salePrice', { country: 'uk', carClass: 'hatch' })).toBeCloseTo(0.92);
  });
});
