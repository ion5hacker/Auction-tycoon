import { describe, expect, it } from 'vitest';
import { balance, dealerById, dealers, currencyById } from '../../data';
import { applyAction, tickAll } from '../game';
import { daySummary } from '../ledger';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { payDelayMs, trustAfterSale, trustLevel, trustLevelIndex, trustOf } from './trust';

const DAY = balance.dayLengthMinutes * 60_000;
const MIN = 60_000;
const levels = balance.trust.levels;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('trust', 0), money: 50_000_000, ...over });
const rich = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 9_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const arrived = (countryId: string, id = 'c1'): Car => ({
  id, lot: { ...rich, id }, price: 1, cost: 1_000_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
  shipment: { countryId, portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false },
});
const open = (s: GameState, dealerId: string, id = 'c1') => applyAction(s, { type: 'sale.open', carId: id, dealerId }).state;
const accept = (s: GameState, id = 'c1') => applyAction(s, { type: 'sale.accept', carId: id });
const withTrust = (s: GameState, dealerId: string, trust: number): GameState => ({ ...s, trust: { ...s.trust, [dealerId]: trust } });

describe('данные характера', () => {
  it('у каждого дилера есть характер и портрет 32×32; уровни доверия возрастают и дают всё больше', async () => {
    const { spriteManifest } = await import('../../scene/assets');
    for (const d of dealers) {
      const p = spriteManifest.sprites[`portrait_${d.id}`];
      expect(p, d.id).toBeDefined();
      expect([p!.rows.length, p!.rows[0]!.length], d.id).toEqual([32, 32]);
    }
    levels.forEach((l, i) => {
      if (i === 0) return expect(l.min).toBe(0);
      expect(l.min).toBeGreaterThan(levels[i - 1]!.min);
      expect(l.budgetMult).toBeGreaterThanOrEqual(levels[i - 1]!.budgetMult);
      expect(l.openingBonus).toBeGreaterThanOrEqual(levels[i - 1]!.openingBonus);
      expect(l.payDelayMult).toBeLessThanOrEqual(levels[i - 1]!.payDelayMult);
    });
    expect(new Set(dealers.map((d) => d.raiseShare)).size).toBeGreaterThan(2); // характеры различаются
  });
});

describe('уровни доверия', () => {
  it('границы порогов', () => {
    levels.forEach((l, i) => {
      expect(trustLevelIndex(l.min)).toBe(i);
      if (l.min > 0) expect(trustLevelIndex(l.min - 1)).toBe(i - 1);
    });
    expect(trustLevelIndex(1e6)).toBe(levels.length - 1);
  });
  it('рост от сделки не выше максимума', () => {
    expect(trustAfterSale(0)).toBe(balance.trust.gainPerSale);
    expect(trustAfterSale(balance.trust.max - 1)).toBe(balance.trust.max);
    expect(trustAfterSale(balance.trust.max)).toBe(balance.trust.max);
  });
});

describe('доверие растёт от сделок', () => {
  it('каждая продажа поднимает доверие именно этого дилера', () => {
    let s = open(fresh({ garage: [arrived('russia')] }), 'dealer_vadim');
    s = accept(s).state;
    expect(trustOf(s, 'dealer_vadim')).toBe(balance.trust.gainPerSale);
    expect(trustOf(s, 'dealer_bat')).toBe(0);
    s = { ...s, garage: [arrived('russia', 'c2')] };
    s = accept(open(s, 'dealer_vadim', 'c2'), 'c2').state;
    expect(trustOf(s, 'dealer_vadim')).toBe(2 * balance.trust.gainPerSale);
  });
  it('отказ и истёкшее предложение доверие не меняют', () => {
    const s = open(fresh({ garage: [arrived('russia')] }), 'dealer_vadim');
    const late = tickAll({ ...s, clock: { ...s.clock, gameMs: s.sales.offers.c1!.expiresAtMs } }).state;
    expect(trustOf(late, 'dealer_vadim')).toBe(0);
  });
});

describe('доверие даёт бонусы', () => {
  const ceilingAt = (trust: number, budget: number) => {
    const d = dealerById.get('dealer_vadim')!;
    const saved = d.budget;
    (d as { budget: number }).budget = budget;
    try {
      return open(withTrust(fresh({ garage: [arrived('russia')] }), 'dealer_vadim', trust), 'dealer_vadim').sales.offers.c1!.ceiling;
    } finally {
      (d as { budget: number }).budget = saved;
    }
  };
  it('бюджет дилера растёт с уровнем: при упоре в бюджет потолок растёт пропорционально множителю', () => {
    const base = ceilingAt(0, 600_000);
    const top = ceilingAt(balance.trust.max, 600_000);
    expect(top / base).toBeCloseTo(levels.at(-1)!.budgetMult, 1);
  });
  it('первое предложение ближе к потолку: средняя доля растёт на openingBonus', () => {
    const share = (trust: number) => {
      let sum = 0;
      const n = 150;
      for (let i = 0; i < n; i++) {
        const o = open(withTrust(fresh({ garage: [arrived('russia')], rng: i + 1 }), 'dealer_vadim', trust), 'dealer_vadim').sales.offers.c1!;
        sum += o.offer / o.ceiling;
      }
      return sum / n;
    };
    expect(share(balance.trust.max) - share(0)).toBeCloseTo(levels.at(-1)!.openingBonus, 1);
  });
});

describe('торгуется по-разному', () => {
  it('после отказа дилер добавляет свою долю разрыва: жёсткий меньше, уступчивый больше', () => {
    const d = dealerById.get('dealer_vadim')!;
    const saved = d.raiseShare;
    const gapShare = (raise: number) => {
      (d as { raiseShare: number }).raiseShare = raise;
      try {
        const o = open(fresh({ garage: [arrived('russia')] }), 'dealer_vadim');
        const offer = o.sales.offers.c1!;
        const after = applyAction(o, { type: 'sale.ask', carId: 'c1', price: offer.ceiling }).state.sales.offers.c1!; // ровно потолок: отказ
        return (after.offer - offer.offer) / (offer.ceiling - offer.offer);
      } finally {
        (d as { raiseShare: number }).raiseShare = saved;
      }
    };
    expect(gapShare(0.3)).toBeCloseTo(0.3, 1);
    expect(gapShare(0.6)).toBeCloseTo(0.6, 1);
    expect(gapShare(0.6)).toBeGreaterThan(gapShare(0.3));
  });
});

describe('задержка оплаты', () => {
  const bat = dealerById.get('dealer_bat')!;
  const sellToBat = (trust = 0) => accept(open(withTrust(fresh({ garage: [arrived('mongolia')] }), 'dealer_bat', trust), 'dealer_bat'));

  it('у кого задержка 0 — деньги сразу, у кого нет — позже', () => {
    expect(dealerById.get('dealer_vadim')!.payDelayMinutes).toBe(0);
    expect(bat.payDelayMinutes).toBeGreaterThan(0);
  });
  it('деньги не приходят в момент сделки, а опыт, журнал и доверие — сразу; долг дилера записан', () => {
    const s0 = open(fresh({ garage: [arrived('mongolia')] }), 'dealer_bat');
    const r = accept(s0);
    expect(r.state.money).toBe(s0.money);
    expect(r.state.garage).toEqual([]);
    expect(r.state.sales.journal).toHaveLength(1);
    expect(trustOf(r.state, 'dealer_bat')).toBe(balance.trust.gainPerSale);
    expect(r.state.receivables).toEqual([{ carId: 'c1', dealerId: 'dealer_bat', amount: r.state.sales.journal[0]!.salePrice, dueAtMs: bat.payDelayMinutes * MIN }]);
    expect(r.events.some((e) => e.type === 'car.sold')).toBe(true);
    expect(r.events.some((e) => e.type === 'money.changed')).toBe(false);
    expect(daySummary(r.state.ledger, 0).revenue).toBe(0);
  });
  it('до срока денег нет; в срок — приходят, книга учёта пишет продажу, долг закрыт', () => {
    const sold = sellToBat().state;
    const due = sold.receivables[0]!;
    const before = tickAll({ ...sold, clock: { ...sold.clock, gameMs: due.dueAtMs - 1 } });
    expect(before.state.money).toBe(sold.money);
    expect(before.state.receivables).toHaveLength(1);
    const paid = tickAll({ ...sold, clock: { ...sold.clock, gameMs: due.dueAtMs } });
    expect(paid.state.money).toBe(sold.money + due.amount);
    expect(paid.state.receivables).toEqual([]);
    expect(paid.events).toContainEqual({ type: 'money.changed', delta: due.amount });
    expect(daySummary(paid.state.ledger, 0).revenue).toBe(due.amount);
  });
  it('офлайн: один тик через дни платит, а продажа записана в день оплаты, не в день тика', () => {
    const sold = sellToBat().state;
    const due = sold.receivables[0]!;
    const paid = tickAll({ ...sold, clock: { ...sold.clock, gameMs: 5 * DAY } }).state;
    expect(paid.money).toBe(sold.money + due.amount);
    expect(daySummary(paid.ledger, 0).revenue).toBe(due.amount);
    expect(daySummary(paid.ledger, 5).revenue).toBe(0);
  });
  it('доверие сокращает задержку по уровню; старый уровень — полная', () => {
    const top = levels.at(-1)!;
    expect(payDelayMs(withTrust(fresh(), 'dealer_bat', balance.trust.max), 'dealer_bat', 4)).toBe(Math.round(4 * top.payDelayMult * MIN));
    expect(payDelayMs(fresh(), 'dealer_bat', 4)).toBe(4 * MIN);
    expect(trustLevel(withTrust(fresh(), 'dealer_bat', 50), 'dealer_bat').payDelayMult).toBe(levels.find((l) => l.min === 50)!.payDelayMult);
    const quick = sellToBat(balance.trust.max).state.receivables[0]!;
    expect(quick.dueAtMs).toBeLessThan(sellToBat(0).state.receivables[0]!.dueAtMs);
  });
  it('очередь выплат переживает сохранение: состояние проходит схему сейва', async () => {
    const { gameStateSchema } = await import('../../schemas/gameState');
    expect(gameStateSchema.safeParse(sellToBat().state).success).toBe(true);
    expect(currencyById.get('MNT')).toBeDefined();
  });
});
