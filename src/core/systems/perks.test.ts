import { describe, expect, it } from 'vitest';
import { balance, perkById, perks } from '../../data';
import { statMod } from '../effects';
import { applyAction } from '../game';
import { MAX_LEVEL } from '../progression/xp';
import { perkPoints, spentPoints } from '../perks/info';
import { createInitialState, type GameState } from '../state';
import { perkBlock } from './perks';
import { dealerById } from '../../data';
import type { Car } from '../logistics/types';
import { mkLot } from '../testing/bidKit';

const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('perks', 0), ...over });
const own = (s: GameState, ...ids: string[]): GameState => ({ ...s, perks: { owned: ids } });
const buy = (s: GameState, perkId: string) => applyAction(s, { type: 'perk.buy', perkId });

describe('данные перков', () => {
  it('цепочки ссылаются на перки той же ветки, без циклов; у каждой ветки есть корень', () => {
    for (const p of perks) {
      for (const a of p.after) expect(perkById.get(a)?.branch, `${p.id} after ${a}`).toBe(p.branch);
      const seen = new Set<string>();
      const walk = (id: string) => {
        expect(seen.has(id), `cycle at ${id}`).toBe(false);
        seen.add(id);
        perkById.get(id)!.after.forEach(walk);
      };
      walk(p.id);
    }
    for (const b of ['trader', 'seller', 'logist']) expect(perks.some((p) => p.branch === b && p.after.length === 0), b).toBe(true);
  });
  it('всё взять нельзя: очков за все уровни меньше суммарной цены (приходится выбирать)', () => {
    expect(perks.reduce((s, p) => s + p.cost, 0)).toBeGreaterThan(MAX_LEVEL - 1);
    expect(balance.xpCurve.length).toBeGreaterThanOrEqual(9);
  });
});

describe('очки перков', () => {
  it('одно очко за уровень после первого, минус потраченное', () => {
    expect(perkPoints(fresh())).toBe(0);
    expect(perkPoints(fresh({ level: 4 }))).toBe(3);
    const s = own(fresh({ level: 4 }), 'quick_hands', 'loyal_client');
    expect(spentPoints(s)).toBe(2);
    expect(perkPoints(s)).toBe(1);
  });
});

describe('покупка перка', () => {
  it('списывает очки, фиксирует перк, событие', () => {
    const r = buy(fresh({ level: 3 }), 'quick_hands');
    expect(r.state.perks.owned).toEqual(['quick_hands']);
    expect(perkPoints(r.state)).toBe(1);
    expect(r.events).toContainEqual({ type: 'perk.bought', perkId: 'quick_hands' });
  });
  it('нельзя: нет очков, уже взят, не взят предыдущий в ветке, неизвестный', () => {
    expect(perkBlock(fresh(), 'quick_hands')).toBe('points');
    const s = fresh({ level: 5 });
    expect(perkBlock(s, 'loyal_client')).toBe('after');
    expect(perkBlock(own(s, 'quick_hands'), 'quick_hands')).toBe('owned');
    expect(perkBlock(s, 'nope')).toBe('unknown');
    expect(buy(fresh(), 'quick_hands').state).toEqual(fresh());
  });
  it('перк за 2 очка требует двух свободных очков', () => {
    const s = own(fresh({ level: 3 }), 'quick_hands', 'loyal_client'); // 2 потрачено, свободных 0
    expect(perkBlock(s, 'diplomat')).toBe('points');
    expect(perkBlock({ ...s, level: 5 }, 'diplomat')).toBe(null);
  });
  it('условие requires перка берётся из данных', () => {
    const p = perkById.get('quick_hands')!;
    const saved = p.requires;
    (p as { requires: unknown }).requires = { rank: 4 };
    try {
      expect(perkBlock(fresh({ level: 5 }), 'quick_hands')).toBe('locked');
    } finally {
      (p as { requires: unknown }).requires = saved;
    }
  });
});

describe('эффекты перков', () => {
  it('идут через effects.ts и складываются с остальными источниками', () => {
    expect(statMod(fresh(), 'auctionFee')).toBe(1);
    expect(statMod(own(fresh(), 'quick_hands', 'loyal_client'), 'auctionFee')).toBeCloseTo(0.9);
    expect(statMod(own(fresh(), 'quick_hands'), 'timerSeconds')).toBeCloseTo(1.2);
    const s = own(fresh(), 'sales_instinct', 'charm', 'sales_master');
    expect(statMod(s, 'salePrice')).toBeCloseTo(1.05);
    expect(statMod(s, 'dealerNitpick')).toBeCloseTo(0.75);
  });
  it('shippingTime сокращает время в пути', () => {
    const lot = mkLot({});
    const car: Car = { id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null };
    const eta = (s: GameState) => applyAction({ ...s, garage: [car] }, { type: 'ship.dispatch', carId: car.id, countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' }).state.garage[0]!.shipment!.arrivesAtMs;
    const base = eta(fresh());
    expect(eta(own(fresh(), 'carrier_deal', 'fast_route'))).toBe(Math.round(base * 0.8));
  });
  it('dealerNitpick: дилер с «Обаянием» находит скрытое реже', () => {
    const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '5', marketPrice: 1_000_000, hidden: { trueGrade: '3', hiddenDefects: [], fraud: null } });
    const car: Car = { id: lot.id, lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived', shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false } };
    const foundShare = (owned: string[]) => {
      let n = 0;
      for (let i = 0; i < 400; i++) {
        const s = own(fresh({ garage: [car], rng: i + 1 }), ...owned);
        const o = applyAction(s, { type: 'sale.open', carId: car.id, dealerId: dealerById.get('dealer_vadim')!.id }).state.sales.offers[car.id]!;
        if (o.found) n++;
      }
      return n / 400;
    };
    const base = foundShare([]);
    const charmed = foundShare(['sales_instinct', 'charm']);
    expect(base).toBeGreaterThan(0.5);
    expect(charmed).toBeLessThan(base - 0.08);
  });
});
