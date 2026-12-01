import { describe, expect, it } from 'vitest';
import { balance } from '../../data';
import { dayEndMs } from '../bidder/due';
import { applyAction, tickAll } from '../game';
import type { Lot } from '../lots/types';
import { createInitialState, type GameState } from '../state';
import { placeBlock } from './bidder';
import { at, BUSY, hall, mkLot, QUIET } from '../testing/bidKit';

const DAY = balance.dayLengthMinutes * 60_000;
const lotN = (n: number, o: Partial<Lot> = {}): Lot => mkLot({ ...QUIET, id: `t-0-${n}`, number: n, seconds: 60, ...o });
const withBidder = (s = { ...createInitialState('bd', 0), rank: 3 }) => applyAction(s, { type: 'staff.hire', roleId: 'bidder' }).state;
const place = (s: GameState, lot: Lot, limit = 250_000) => applyAction(s, { type: 'bidder.place', lot, limit }).state;
const ids = (s: GameState) => s.bidder.orders.map((o) => o.lot.id);

describe('постановка поручения', () => {
  it('без биддера нельзя; с биддером — встаёт в очередь', () => {
    const s0 = { ...createInitialState('bd', 0), rank: 3 };
    expect(placeBlock(s0, lotN(1), 250_000)).toBe('no_bidder');
    expect(place(s0, lotN(1))).toBe(s0);
    const s = place(withBidder(), lotN(1));
    expect(ids(s)).toEqual(['t-0-1']);
    expect(s.bidder.orders[0]).toMatchObject({ limit: 250_000 });
  });
  it('проверки: дубль, шаг, ниже старта, чужой день, переполнение, лот уже торгуется', () => {
    const s = place(withBidder(), lotN(1));
    expect(placeBlock(s, lotN(1), 250_000)).toBe('taken');
    expect(placeBlock(s, lotN(2), 250_001)).toBe('step');
    expect(placeBlock(s, lotN(2), 25_000)).toBe('low');
    expect(placeBlock(s, lotN(2, { day: balance.bidder.daysAhead + 1 }), 250_000)).toBe('day');
    expect(placeBlock(at(s, DAY * 2), lotN(2, { day: 1 }), 250_000)).toBe('day'); // прошедший день
    const live = applyAction(s, { type: 'bid.start', lot: lotN(2), hall }).state;
    expect(placeBlock(live, lotN(2), 250_000)).toBe('taken');
    let full = withBidder();
    for (let i = 1; i <= balance.bidder.maxOrders; i++) full = place(full, lotN(i));
    expect(placeBlock(full, lotN(99), 250_000)).toBe('full');
  });
  it('отмена снимает поручение; неизвестный лот — ничего', () => {
    const s = place(withBidder(), lotN(1));
    expect(applyAction(s, { type: 'bidder.cancel', lotId: 'zzz' }).state).toBe(s);
    expect(ids(applyAction(s, { type: 'bidder.cancel', lotId: 't-0-1' }).state)).toEqual([]);
  });
});

describe('исполнение', () => {
  it('биддер сам торгует и покупает лот, оплата остаётся игроку', () => {
    const s0 = place(withBidder(), lotN(1));
    const r = tickAll(at(s0, 120_000));
    expect(r.state.bidder.orders).toEqual([]);
    expect(r.state.bidding.results['t-0-1']).toMatchObject({ status: 'won', leader: 'player', price: 200_000 });
    expect(r.state.purchases.map((p) => p.lot.id)).toEqual(['t-0-1']);
    expect(r.events).toContainEqual({ type: 'lot.won', lotId: 't-0-1', modelId: r.state.purchases[0]!.lot.modelId, price: 200_000 });
  });
  it('поручение = торги биддера, начатые с тем же лимитом в то же время', () => {
    const lot = mkLot({ ...BUSY, id: 't-0-1', number: 1 });
    const viaBidder = tickAll(at(place(withBidder(), lot, 900_000), DAY)).state.bidding.results[lot.id]!;
    expect(viaBidder.by).toBe('bidder');
    let m = applyAction(withBidder(), { type: 'bid.start', lot, hall, limit: 900_000, by: 'bidder' }).state;
    m = tickAll(at(m, DAY)).state;
    const manual = m.bidding.results[lot.id]!;
    expect(viaBidder).toEqual(manual);
  });
  it('очередь: по номеру лота, каждый следующий начинается, когда закончился предыдущий', () => {
    let s = withBidder();
    for (const n of [3, 1, 2]) s = place(s, lotN(n, { seconds: 90 }));
    const r = tickAll(at(s, DAY)).state.bidding.results;
    expect(r['t-0-1']!.endedAtMs).toBe(90_000);
    expect(r['t-0-2']!.endedAtMs).toBe(180_000);
    expect(r['t-0-3']!.endedAtMs).toBe(270_000);
  });
  it('офлайн: часы прыгнули на дни вперёд, поручения доиграны задним числом внутри своего дня', () => {
    let s = withBidder();
    for (const n of [1, 2]) s = place(s, lotN(n));
    const r = tickAll(at(s, DAY * 3 + 5)).state;
    expect(r.bidding.sessions).toEqual([]);
    for (const n of [1, 2]) expect(r.bidding.results[`t-0-${n}`]!.endedAtMs).toBeLessThan(dayEndMs(0));
    expect(r.bidder.orders).toEqual([]);
  });
  it('не помещается в день — лишние поручения снимаются с событием', () => {
    let s = withBidder();
    for (let n = 1; n <= 5; n++) s = place(s, lotN(n, { seconds: 300 })); // 4 × 300 с = целый день (20 мин)
    const r = tickAll(at(s, DAY * 2));
    expect(Object.keys(r.state.bidding.results).sort()).toEqual(['t-0-1', 't-0-2', 't-0-3', 't-0-4']);
    expect(r.events).toContainEqual({ type: 'bidder.dropped', lotId: 't-0-5', reason: 'day_over', day: 0 });
    expect(r.state.bidder.orders).toEqual([]);
  });
  it('торги игрока биддеру не мешают: его лот идёт параллельно', () => {
    let s = place(withBidder(), lotN(2));
    s = applyAction(s, { type: 'bid.start', lot: lotN(1, { seconds: 100 }), hall }).state;
    const mid = tickAll(at(s, 50_000)).state;
    expect(mid.bidding.sessions.map((x) => [x.lot.id, x.by])).toEqual([['t-0-1', 'player'], ['t-0-2', 'bidder']]);
    expect(ids(mid)).toEqual([]);
    const done = tickAll(at(mid, 400_000)).state;
    expect(done.bidding.results['t-0-1']).toMatchObject({ endedAtMs: 100_000, by: 'player' });
    expect(done.bidding.results['t-0-2']).toMatchObject({ endedAtMs: 60_000, by: 'bidder' });
  });
  it('лот, который торгует сам игрок, биддер не берёт: поручение снимается', () => {
    let s = place(withBidder(), lotN(1));
    s = applyAction(s, { type: 'bid.start', lot: lotN(1), hall }).state;
    const r = tickAll(at(s, 1000));
    expect(r.state.bidder.orders).toEqual([]);
    expect(r.events).toContainEqual({ type: 'bidder.dropped', lotId: 't-0-1', reason: 'taken', day: 0 });
    expect(r.state.bidding.sessions.map((x) => x.by)).toEqual(['player']);
  });
  it('нет денег — лимит режется до доступного: торги идут, но покупки нет', () => {
    const s = place(withBidder({ ...{ ...createInitialState('bd', 0), rank: 3 }, money: 200_000 }), lotN(1));
    // после найма денег меньше стартовой цены со сборами
    const poor = { ...s, money: 1000 };
    const r = tickAll(at(poor, 120_000)).state;
    expect(r.bidding.results['t-0-1']!.status).toBe('unsold');
    expect(r.purchases).toEqual([]);
  });
});

describe('биддер уволен', () => {
  it('без биддера очередь стоит, но в конце дня снимается', () => {
    let s = place(withBidder(), lotN(1));
    s = applyAction(s, { type: 'staff.fire', employeeId: s.staff.hired[0]!.id }).state;
    const mid = tickAll(at(s, DAY / 2)).state;
    expect(ids(mid)).toEqual(['t-0-1']);
    expect(mid.bidding.results['t-0-1']).toBeUndefined();
    const end = tickAll(at(mid, DAY + 1));
    expect(end.state.bidder.orders).toEqual([]);
    expect(end.events).toContainEqual({ type: 'bidder.dropped', lotId: 't-0-1', reason: 'day_over', day: 0 });
  });
  it('нанят снова в тот же день — поручение исполняется', () => {
    // No random world events here (a "hall closed" day would hide what is tested: the rehire).
    const calm = { ...createInitialState('bd', 0), rank: 3, events: { active: [], generatedThroughDay: 1_000 } };
    let s = place(withBidder(calm), lotN(1));
    s = applyAction(s, { type: 'staff.fire', employeeId: s.staff.hired[0]!.id }).state;
    s = tickAll(at(s, 1000)).state;
    s = applyAction(s, { type: 'staff.hire', roleId: 'bidder' }).state;
    expect(tickAll(at(s, 300_000)).state.bidding.results['t-0-1']).toBeDefined();
  });
});

describe('детерминизм и сейв', () => {
  it('те же действия — то же состояние', () => {
    const play = () => {
      let s = withBidder();
      for (const n of [2, 1]) s = place(s, mkLot({ ...BUSY, id: `t-0-${n}`, number: n }), 800_000);
      return tickAll(at(s, DAY)).state;
    };
    expect(play()).toEqual(play());
  });
});

/** Без мировых событий: на сиде теста завтра Токио закрыт («tokyo_closed»), это проверяется отдельно. */
const calm = (s: GameState): GameState => ({ ...s, events: { active: [], generatedThroughDay: 99 } });

describe('поручения на будущие торги', () => {
  it('лот следующего дня можно поручить; торги начнутся в начале его дня, не раньше', () => {
    const tomorrow = lotN(1, { id: 't-1-1', day: 1 });
    let s = place(calm(withBidder()), tomorrow);
    expect(ids(s)).toEqual(['t-1-1']);
    s = tickAll(at(s, DAY - 1000)).state;
    expect(s.bidding.sessions).toEqual([]);
    expect(ids(s)).toEqual(['t-1-1']);
    s = tickAll(at(s, DAY + 1000)).state;
    expect(s.bidding.sessions.map((x) => x.lot.id)).toEqual(['t-1-1']);
    expect(s.bidding.sessions[0]!.startedAtMs).toBe(DAY);
  });
  it('поручение на завтра не задерживает сегодняшнее, даже с меньшим номером лота', () => {
    const s = place(place(withBidder(), lotN(1, { id: 't-1-1', day: 1 })), lotN(5));
    const r = tickAll(at(s, 1000)).state;
    expect(r.bidding.sessions.map((x) => x.lot.id)).toEqual(['t-0-5']);
  });
  it('игрок не может начать живые торги по лоту будущего дня', () => {
    const s = withBidder();
    const lot = lotN(1, { id: 't-1-1', day: 1 });
    expect(applyAction(s, { type: 'bid.start', lot, hall }).state.bidding.sessions).toEqual([]);
  });
});

describe('торги по поручению не начались', () => {
  it('зал закрыт событием: поручение снимается с причиной, биддер его не «берёт» (нагрузки нет)', () => {
    let s = place(withBidder(), lotN(1));
    s = { ...s, events: { active: [{ id: 'tokyo_closed', startMs: 0, endMs: DAY }], generatedThroughDay: 99 } };
    const r = tickAll(at(s, 1000));
    expect(r.state.bidding.sessions).toEqual([]);
    expect(ids(r.state)).toEqual([]);
    expect(r.events).toContainEqual({ type: 'bidder.dropped', lotId: 't-0-1', reason: 'closed', day: 0 });
    expect(r.events.some((e) => e.type === 'bidder.took')).toBe(false);
  });
});

