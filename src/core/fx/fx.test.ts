import { describe, expect, it } from 'vitest';
import { balance, carById, cars, countries, currencies, currencyById, dealerById, dealers, staffRoleById } from '../../data';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { askStepOf, baseRateOf, deviation, nextRate, rateOf, toYen, trend } from './rates';
import { mkLot } from '../testing/bidKit';

const DAY = balance.dayLengthMinutes * 60_000;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...{ ...createInitialState('fx', 0), rank: 3, events: { active: [], generatedThroughDay: 100_000 }, rivals: { stats: {}, day: 100_000, recent: [] } }, money: 50_000_000, ...over });
const atDay = (s: GameState, day: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: day * DAY } });
/** Машина из Японии, прибывшая в страну `countryId`. */
const lot = mkLot({ modelId: 'tomowa_hybria', year: 2022, grade: '4', marketPrice: 1_000_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const car = (countryId: string): Car => ({
  id: lot.id, lot, price: 1, cost: 1_000_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
  shipment: { countryId, portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false },
});
const foreign = currencies.filter((c) => c.id !== 'JPY');

describe('курсы: данные и старт', () => {
  it('иена — единица без колебаний; у всех стран валюта из справочника; шаг цены ≈ 1000 ¥ по базовому курсу', () => {
    expect(currencyById.get('JPY')).toMatchObject({ baseRate: 1, volatility: 0 });
    for (const c of countries) expect(currencyById.has(c.currency), c.id).toBe(true);
    for (const c of foreign) {
      const stepYen = c.askStep * c.baseRate;
      expect(stepYen, c.id).toBeGreaterThan(400);
      expect(stepYen, c.id).toBeLessThan(2500);
    }
  });
  it('новая игра стартует с базовыми курсами', () => {
    for (const c of currencies) expect(rateOf(fresh(), c.id)).toBe(c.baseRate);
    expect(deviation(fresh(), 'RUB')).toBe(0);
    expect(trend(fresh(), 'RUB')).toBe(0);
  });
});

describe('колебание курсов', () => {
  it('в день 0 и повторным тиком в тот же день ничего не меняется', () => {
    const s = fresh();
    expect(tickAll(s).state).toBe(s);
    const d3 = tickAll(atDay(s, 3)).state;
    expect(tickAll(d3).state).toBe(d3);
  });
  it('курс меняется по дням, остаётся положительным и в границах ±maxDeviation от базового', () => {
    let s = fresh();
    for (let day = 1; day <= 400; day++) {
      s = tickAll(atDay(s, day)).state;
      for (const c of foreign) {
        const dev = rateOf(s, c.id) / c.baseRate - 1;
        expect(dev, `${c.id} day ${day}`).toBeGreaterThanOrEqual(-balance.fx.maxDeviation - 1e-9);
        expect(dev, `${c.id} day ${day}`).toBeLessThanOrEqual(balance.fx.maxDeviation + 1e-9);
      }
    }
    expect(foreign.some((c) => rateOf(s, c.id) !== c.baseRate)).toBe(true);
    expect(rateOf(s, 'JPY')).toBe(1);
  });
  it('офлайн: один тик через много дней даёт те же курсы, что тик каждый день (поток от сида, валюты и дня)', () => {
    let daily = fresh();
    for (let day = 1; day <= 20; day++) daily = tickAll(atDay(daily, day)).state;
    const jump = tickAll(atDay(fresh(), 20)).state;
    expect(jump.fx.rates).toEqual(daily.fx.rates);
    expect(jump.fx.prev).toEqual(daily.fx.prev);
    expect(jump.fx.paidThroughDay).toBe(20);
  });
  it('другой сид — другие курсы; тот же сид — те же', () => {
    const run = (seed: string) => tickAll(atDay({ ...fresh(), seed }, 10)).state.fx.rates;
    expect(run('a')).toEqual(run('a'));
    expect(run('a')).not.toEqual(run('b'));
  });
  it('возвращается к базе: среднее по долгому прогону близко к базовому, а у стабильной валюты отклонения меньше', () => {
    const c = currencyById.get('RUB')!;
    let rate = c.baseRate;
    let sum = 0;
    const n = 3000;
    for (let day = 1; day <= n; day++) {
      rate = nextRate('long', c, rate, day);
      sum += rate;
    }
    expect(Math.abs(sum / n / c.baseRate - 1)).toBeLessThan(0.1);
    const spread = (id: string) => {
      const cur = currencyById.get(id)!;
      let r = cur.baseRate;
      const devs: number[] = [];
      for (let day = 1; day <= 2000; day++) {
        r = nextRate('spread', cur, r, day);
        devs.push(Math.abs(r / cur.baseRate - 1));
      }
      return devs.reduce((x, y) => x + y, 0) / devs.length;
    };
    expect(spread('NZD')).toBeLessThan(spread('KGS'));
  });
  it('тренд и отклонение отражают последний шаг', () => {
    const s = tickAll(atDay(fresh(), 1)).state;
    const up = rateOf(s, 'RUB') > baseRateOf('RUB');
    expect(trend(s, 'RUB')).toBe(rateOf(s, 'RUB') > s.fx.prev.RUB! ? 1 : -1);
    expect(deviation(s, 'RUB') > 0).toBe(up);
  });
  it('перевод в иены идёт по текущему курсу', () => {
    const s = { ...fresh(), fx: { ...fresh().fx, rates: { ...fresh().fx.rates, RUB: 2 } } };
    expect(toYen(s, 'RUB', 1000)).toBe(2000);
    expect(askStepOf('NZD')).toBe(10);
  });
});

describe('продажа по текущему курсу (курс не фиксируется)', () => {
  const withRate = (s: GameState, code: string, rate: number): GameState => ({ ...s, fx: { ...s.fx, rates: { ...s.fx.rates, [code]: rate } } });
  const open = (s: GameState, dealerId = 'dealer_vadim') => applyAction(s, { type: 'sale.open', carId: lot.id, dealerId }).state;

  it('открыли по одному курсу, продали по другому — деньги по новому; журнал хранит курс и вклад курса', () => {
    const base = fresh({ garage: [car('russia')] });
    const opened = open(base);
    const o = opened.sales.offers[lot.id]!;
    const base1 = baseRateOf('RUB');
    const up = withRate(opened, 'RUB', base1 * 1.25);
    const sold = applyAction(up, { type: 'sale.accept', carId: lot.id }).state;
    expect(sold.money).toBe(opened.money + Math.round(o.offer * base1 * 1.25));
    expect(sold.sales.journal[0]).toMatchObject({ currency: 'RUB', local: o.offer, rate: base1 * 1.25, salePrice: Math.round(o.offer * base1 * 1.25), fxEffect: Math.round(o.offer * base1 * 1.25) - Math.round(o.offer * base1) });
    expect(sold.sales.journal[0]!.fxEffect).toBeGreaterThan(0);
    const down = applyAction(withRate(opened, 'RUB', base1 * 0.8), { type: 'sale.accept', carId: lot.id }).state;
    expect(down.sales.journal[0]!.fxEffect).toBeLessThan(0);
    expect(down.money).toBeLessThan(sold.money);
  });
  it('торг в местной валюте идёт по тем же правилам: потолок скрыт, шаг — шаг валюты', () => {
    const o = open(fresh({ garage: [car('russia')] })).sales.offers[lot.id]!;
    expect(o.currency).toBe('RUB');
    expect(o.offer % askStepOf('RUB')).toBe(0);
    expect(o.ceiling % askStepOf('RUB')).toBe(0);
  });
  it('курс не влияет на сам торг: потолок и предложение в валюте не зависят от курса сегодня', () => {
    const a = open(fresh({ garage: [car('russia')] })).sales.offers[lot.id]!;
    const b = open(withRate(fresh({ garage: [car('russia')] }), 'RUB', baseRateOf('RUB') * 1.3)).sales.offers[lot.id]!;
    expect(b.ceiling).toBe(a.ceiling);
    expect(b.offer).toBe(a.offer);
  });
});

describe('новые страны', () => {
  const novel = countries.filter((c) => c.id !== 'russia');
  it('у каждой страны есть дилер, валюта, спрос по всем моделям и маршруты', () => {
    for (const c of countries) {
      expect(dealers.some((d) => d.countryId === c.id), c.id).toBe(true);
      for (const m of cars) expect(m.demand[c.id], `${m.id}.${c.id}`).toBeGreaterThanOrEqual(0); // 0 — страна эту модель не берёт
      expect(cars.some((m) => (m.demand[c.id] ?? 0) > 0), c.id).toBe(true);
    }
    expect(novel.length).toBeGreaterThanOrEqual(3);
  });
  it('новые страны закрыты юристом; Новая Зеландия ещё и офисом 2-го уровня', () => {
    for (const c of novel) expect(c.requires.staff, c.id).toContain('lawyer');
    expect(countries.find((c) => c.id === 'new_zealand')!.requires.officeLevel).toBe(2);
    expect(staffRoleById.has('lawyer')).toBe(true);
  });
  it('без юриста в Монголию отправить нельзя, с юристом — можно, и рейс идёт дольше/дороже по данным страны', () => {
    const stock: Car = { ...car('russia'), id: 'm', status: 'in_garage', shipment: null, lot: { ...lot, id: 'm' } };
    const send = (s: GameState, countryId: string) => applyAction(s, { type: 'ship.dispatch', carId: 'm', countryId, portId: 'toyama', carrierId: 'tokai_line' }).state;
    const s0 = fresh({ garage: [stock] });
    expect(send(s0, 'mongolia').garage[0]!.status).toBe('in_garage');
    const hired = applyAction(s0, { type: 'staff.hire', roleId: 'lawyer' }).state;
    expect(send(hired, 'mongolia').garage[0]!.status).toBe('shipping');
    const kg = send(hired, 'kyrgyzstan').garage[0]!.shipment!;
    const mn = send(hired, 'mongolia').garage[0]!.shipment!;
    expect(kg.arrivesAtMs - kg.departedAtMs).toBeGreaterThan(mn.arrivesAtMs - mn.departedAtMs); // транзит через Россию дольше
  });
  it('машина в Монголии продаётся дилеру Монголии в тугриках', () => {
    const c: Car = { ...car('mongolia') };
    const o = applyAction(fresh({ garage: [c] }), { type: 'sale.open', carId: lot.id, dealerId: 'dealer_bat' }).state.sales.offers[lot.id]!;
    expect(o.currency).toBe('MNT');
    expect(o.offer % askStepOf('MNT')).toBe(0);
    expect(Math.round(o.offer * baseRateOf('MNT'))).toBeLessThanOrEqual(dealerById.get('dealer_bat')!.budget + askStepOf('MNT') * baseRateOf('MNT'));
  });
  it('дилер чужой страны не принимает машину', () => {
    const s = fresh({ garage: [car('mongolia')] });
    expect(applyAction(s, { type: 'sale.open', carId: lot.id, dealerId: 'dealer_vadim' }).state.sales.offers).toEqual({});
  });
  it('спрос в новых странах отличается: монголы любят внедорожники, киргизы — седаны', () => {
    const suv = carById.get('tomowa_ravo')!;
    const sedan = carById.get('tomowa_corolo')!;
    expect(suv.demand.mongolia!).toBeGreaterThan(sedan.demand.mongolia!);
    expect(sedan.demand.kyrgyzstan!).toBeGreaterThan(suv.demand.kyrgyzstan!);
  });
});
