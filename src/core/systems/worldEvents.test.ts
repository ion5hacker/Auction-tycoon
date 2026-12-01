import { describe, it, expect } from 'vitest';
import { auctionById, balance, countryById, currencyById, worldEventById, worldEvents } from '../../data';
import { statMod } from '../effects';
import { applyAction, tickAll } from '../game';
import { generateLots } from '../lots/generate';
import { createInitialState, type GameState } from '../state';
import { activeEvents, dealerVanished, hallClosed } from '../worldEvents/info';
import { shippingQuote } from '../logistics/quote';
import { monthOfDay } from '../day';

const DAY = balance.dayLengthMinutes * 60_000;
const fresh = (over: Partial<GameState> = {}): GameState => ({ ...createInitialState('ev', 0), rank: 2, money: 10_000_000, ...over });
const at = (s: GameState, ms: number): GameState => ({ ...s, clock: { ...s.clock, gameMs: ms } });
const withActive = (s: GameState, id: string, endMs = 10 * DAY): GameState => ({ ...s, events: { ...s.events, active: [{ id, startMs: 0, endMs }] } });

/** Первый день, в который при данном сиде случается событие. */
function firstEventDay(seed: string): { s: GameState; day: number } {
  for (let day = 0; day < 200; day++) {
    const s = tickAll(at(fresh({ seed }), day * DAY)).state;
    if (s.events.active.length > 0) return { s, day };
  }
  throw new Error('no event in 200 days');
}

describe('данные событий', () => {
  it('ссылки целы: валюта скачка и зал закрытия существуют; у каждого события есть действие', () => {
    for (const e of worldEvents) {
      if (e.fxShock) expect(currencyById.has(e.fxShock.currency), e.id).toBe(true);
      if (e.closesHall) expect(auctionById.has(e.closesHall), e.id).toBe(true);
      for (const fx of e.effects ?? []) if (fx.country) expect(countryById.has(fx.country), `${e.id} ${fx.country}`).toBe(true);
      expect(e.effects || e.fxShock || e.closesHall || e.vanishDealer || e.poach, e.id).toBeTruthy();
    }
  });
});

describe('розыгрыш событий', () => {
  it('до ранга из данных событий нет и розыгрыш не начинается', () => {
    const s = fresh({ rank: 1 });
    for (let d = 0; d < 30; d++) expect(tickAll(at(s, d * DAY)).state.events).toEqual(s.events);
  });
  it('событие случается; повторный тик того же дня ничего не меняет; результат от сида и дня', () => {
    const { s, day } = firstEventDay('a');
    expect(tickAll(s).state).toBe(s);
    expect(firstEventDay('a').day).toBe(day);
    expect(s.events.generatedThroughDay).toBe(day);
    const a = s.events.active[0]!;
    const e = worldEvents.find((x) => x.id === a.id)!;
    expect(a.endMs - a.startMs).toBeGreaterThanOrEqual(e.days.min * DAY);
    expect(a.endMs - a.startMs).toBeLessThanOrEqual(e.days.max * DAY);
  });
  it('частота около chancePerDay, разные события выпадают', () => {
    let started = 0;
    const kinds = new Set<string>();
    let s = fresh({ seed: 'freq' });
    for (let d = 0; d < 300; d++) {
      const r = tickAll(at(s, d * DAY));
      s = r.state;
      for (const e of r.events) if (e.type === 'world.started') { started++; kinds.add(e.eventId); }
    }
    expect(started / 300).toBeGreaterThan(balance.events.chancePerDay * 0.5);
    expect(started / 300).toBeLessThan(balance.events.chancePerDay * 1.2);
    expect(kinds.size).toBeGreaterThanOrEqual(5);
  });
  it('истёкшее событие снимается и сообщает world.ended', () => {
    const s = withActive(at(fresh(), 3 * DAY), 'storm', 3 * DAY);
    const r = tickAll(s);
    expect(r.state.events.active.some((a) => a.id === 'storm')).toBe(false);
    expect(r.events).toContainEqual({ type: 'world.ended', eventId: 'storm' });
  });
});

describe('действие событий', () => {
  it('эффекты идут через effects.ts: шторм удлиняет доставку и повышает риск; после конца — множитель 1', () => {
    const s = withActive(fresh(), 'storm');
    const fx = worldEvents.find((e) => e.id === 'storm')!.effects!;
    expect(statMod(s, 'shippingTime')).toBeCloseTo(1 + fx.find((e) => e.stat === 'shippingTime')!.mod);
    expect(statMod(s, 'damageRisk')).toBeCloseTo(1 + fx.find((e) => e.stat === 'damageRisk')!.mod);
    expect(statMod(at(s, 11 * DAY), 'shippingTime')).toBe(1);
  });
  it('скачок курса применяется в день начала: курс = курс без события × множитель, в пределах максимального отклонения', () => {
    const base = currencyById.get('RUB')!.baseRate;
    const mult = worldEvents.find((e) => e.id === 'rub_crash')!.fxShock!.mult;
    let found = false;
    for (let day = 0; day < 400 && !found; day++) {
      const seed = `fx${day}`;
      const s = tickAll(at(fresh({ seed }), day * DAY)).state;
      if (!s.events.active.some((x) => x.id === 'rub_crash')) continue;
      found = true;
      const calm = tickAll(at(fresh({ seed, rank: 1 }), day * DAY)).state.fx.rates.RUB!; // тот же день без событий
      const lo = base * (1 - balance.fx.maxDeviation);
      expect(s.fx.rates.RUB!).toBeCloseTo(Math.max(lo, calm * mult), 9);
      expect(s.fx.rates.RUB!).toBeGreaterThanOrEqual(lo - 1e-9);
    }
    expect(found).toBe(true);
  });
  it('закрытый зал: торгов нет, пока событие идёт; после — снова можно', () => {
    const hall = auctionById.get('tokyo_central')!;
    const day = [...Array(7).keys()].find((d) => generateLots(hall, d, 'ev').length > 0)!;
    const lot = generateLots(hall, day, 'ev')[0]!;
    const s = withActive(fresh({ seed: 'ev' }), 'tokyo_closed');
    expect(hallClosed(s, hall.id)).toBe(true);
    expect(applyAction(s, { type: 'bid.start', lot, hall }).state.bidding.sessions).toEqual([]);
    const later = at(s, 11 * DAY);
    expect(hallClosed(later, hall.id)).toBe(false);
    expect(activeEvents(later)).toEqual([]);
  });
});

describe('события по странам, сезонам и с целью', () => {
  it('тайфун бьёт только по направлениям из данных: в Новую Зеландию дольше, в Россию — как обычно', () => {
    const s = withActive(fresh({ rank: 6 }), 'typhoon_pacific');
    const base = fresh({ rank: 6 });
    const nz = { hallId: 'tokyo_central', countryId: 'new_zealand', portId: 'yokohama', carrierId: 'tokai_line' };
    const ru = { hallId: 'tokyo_central', countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line' };
    const q = (st: GameState, r: typeof nz) => shippingQuote(st, r)?.travelMs;
    if (q(base, nz) === undefined || q(base, ru) === undefined) throw new Error('route data changed: fix the test routes');
    expect(q(s, nz)!).toBeGreaterThan(q(base, nz)!);
    expect(q(s, ru)).toBe(q(base, ru));
    expect(statMod(s, 'damageRisk', { country: 'usa' })).toBeGreaterThan(1);
    expect(statMod(s, 'damageRisk', { country: 'russia' })).toBe(1);
  });

  it('сезонное событие выпадает только в свои месяцы', () => {
    const rush = worldEventById.get('new_year_rush')!;
    for (let day = 0; day < 400; day++) {
      const s = tickAll(at(fresh({ seed: `season-${day % 7}` }), day * DAY)).state;
      for (const a of s.events.active) if (a.id === rush.id) expect(rush.months).toContain(monthOfDay(Math.floor(a.startMs / DAY)));
    }
  });

  it('дилер пропал: выбран тот, кто должен больше всех; долг списан с событием, продать ему нельзя', () => {
    const owe = (dealerId: string, amount: number, carId: string) => ({ carId, dealerId, amount, dueAtMs: 5 * DAY });
    let s = fresh({ receivables: [owe('dealer_vadim', 100, 'c1'), owe('dealer_bat', 900, 'c2')] });
    // Событие уже идёт (как выбирается цель — следующий тест).
    s = { ...s, events: { active: [{ id: 'dealer_vanishes', startMs: 0, endMs: 3 * DAY, target: 'dealer_bat' }], generatedThroughDay: 99 } };
    expect(dealerVanished(s, 'dealer_bat')).toBe(true);
    const r = applyAction(at(s, 1000), { type: 'sale.tick' });
    expect(r.state.receivables.map((x) => x.carId)).toEqual(['c1']);
    expect(r.events).toContainEqual({ type: 'debt.lost', dealerId: 'dealer_bat', carId: 'c2', amount: 900 });
    // Машина, приплывшая в Монголию, — Бату её не продать, пока он «пропал».
    const lot = generateLots(auctionById.get('tokyo_central')!, 0, 'ev')[0]!;
    const car = { id: 'm1', lot, price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived' as const,
      shipment: { countryId: 'mongolia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false } };
    const withCar = { ...r.state, rank: 6, garage: [car] };
    expect(applyAction(withCar, { type: 'sale.open', carId: 'm1', dealerId: 'dealer_bat' }).state).toBe(withCar);
    const calm = { ...withCar, events: { active: [], generatedThroughDay: 99 } };
    expect(applyAction(calm, { type: 'sale.open', carId: 'm1', dealerId: 'dealer_bat' }).state.sales.offers.m1).toBeDefined();
  });

  it('цель «пропавшего дилера» и «переманивания» выбирается по состоянию; без цели событие не выпадает', () => {
    const owe = (dealerId: string, amount: number) => ({ carId: dealerId, dealerId, amount, dueAtMs: 5 * DAY });
    const seen = new Map<string, string | undefined>();
    for (let day = 0; day < 600 && seen.size < 2; day++) {
      const s = fresh({ seed: 'targets', receivables: [owe('dealer_vadim', 100), owe('dealer_bat', 900)] });
      const r = tickAll(at(s, day * DAY));
      for (const e of r.events) if (e.type === 'world.started' && (e.eventId === 'dealer_vanishes' || e.eventId === 'staff_poached')) seen.set(e.eventId, e.target);
    }
    expect(seen.get('dealer_vanishes')).toBe('dealer_bat');
    expect(seen.has('staff_poached')).toBe(false); // штата нет — переманивать некого
  });

  it('переманивание: деньги есть — премия в retainDays зарплат и сотрудник остаётся; нет — уходит', () => {
    const hired = applyAction(fresh(), { type: 'staff.hire', roleId: 'bidder' }).state;
    const id = hired.staff.hired[0]!.id;
    const started = (st: GameState) => applyAction(st, { type: 'staff.events', events: [{ type: 'world.started', eventId: 'staff_poached', target: id }] } as never);
    const rich = started(hired);
    expect(rich.state.staff.hired.map((e) => e.id)).toEqual([id]);
    expect(rich.events.some((e) => e.type === 'staff.retained')).toBe(true);
    expect(rich.state.money).toBeLessThan(hired.money);
    const poor = started({ ...hired, money: 0 });
    expect(poor.state.staff.hired).toEqual([]);
    expect(poor.events).toContainEqual({ type: 'staff.left', employeeId: id, reason: 'poached' });
  });
});

