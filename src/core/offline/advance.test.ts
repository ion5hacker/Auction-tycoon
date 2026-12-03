import { describe, expect, it } from 'vitest';
import { auctions, balance, staffRoleById } from '../../data';
import { dayAt, dayStartMs } from '../day';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { isAuctionDay } from '../lots/generate';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { waitingCars } from '../crew/containers';
import { advanceTo, CATCH_UP_STEP_MS } from './advance';

const hall = auctions.find((h) => h.id === 'tokyo_central')!;
const DAY = [...Array(14).keys()].find((d) => isAuctionDay(hall, d))!;
/** Тихий мир ранга 4: без соперников, курсы и зарплаты оплачены вперёд, деньги есть. */
const world = (over: Partial<GameState> = {}): GameState => {
  const s = createInitialState('advance', 0);
  return {
    ...s,
    rank: 4,
    money: 50_000_000,
    office: { ...s.office, level: 3 },
    rivals: { stats: {}, day: 100_000, recent: [] },
    clock: { ...s.clock, gameMs: dayStartMs(DAY) + 1 },
    fx: { ...s.fx, paidThroughDay: 100_000 },
    staff: { ...s.staff, paidThroughDay: 100_000 },
    ...over,
  };
};
const lotOf = (id: string) => mkLot({ id, hallId: hall.id, modelId: 'tomowa_hybria', year: 2021, grade: '4', marketPrice: 1_500_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const car = (id: string): Car => ({ id, lot: lotOf(id), price: 1, cost: 600_000, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null, idleSinceMs: dayStartMs(DAY) });
const at = (s: GameState, gameMs: number) => ({ ...s.clock, gameMs });

describe('догон времени шагами', () => {
  it('короткий шаг — обычный тик', () => {
    const s = world();
    const clock = at(s, s.clock.gameMs + CATCH_UP_STEP_MS);
    expect(advanceTo(s, clock)).toEqual(tickAll({ ...s, clock }));
  });

  it('офлайн штат работает каждый день, а не один раз в конце: логист за три дня отправляет три дневные нормы', () => {
    const perDay = staffRoleById.get('logistician')!.work!.perDay;
    const garage = Array.from({ length: 3 * perDay }, (_, i) => car(`c${i}`));
    const s = applyAction(world({ garage, events: { active: [], generatedThroughDay: 100_000 } }), { type: 'staff.hire', roleId: 'logistician' }).state;
    const end = dayStartMs(DAY + 2) + 60_000;
    const r = advanceTo(s, at(s, end));
    expect(r.state.clock.gameMs).toBe(end);
    expect(waitingCars(r.state)).toHaveLength(0);
    // Один прыжок без шагов (как было) успевает только одну дневную норму.
    expect(waitingCars(tickAll({ ...s, clock: at(s, end) }).state).length).toBeGreaterThan(0);
  });

  it('заказы и мировые события пропущенных дней не разыгрываются: только на день возвращения', () => {
    const s = world({ trust: { dealer_vadim: 60, dealer_bat: 60 } });
    const back = DAY + 6;
    const r = advanceTo(s, at(s, dayStartMs(back) + 60_000));
    expect(r.state.orders.open.map((o) => dayAt(o.createdAtMs)).filter((d) => d !== back)).toEqual([]);
    expect(r.events.filter((e) => e.type === 'order.failed')).toEqual([]);
    expect(r.state.events.generatedThroughDay).toBe(back);
    for (const e of r.events.filter((x) => x.type === 'world.started')) {
      expect(r.state.events.active.find((a) => a.id === (e as { eventId: string }).eventId)?.startMs).toBeGreaterThanOrEqual(dayStartMs(back));
    }
  });

  it('догон длиннее лимита офлайна укладывается в разумное число шагов', () => {
    const steps = Math.ceil((balance.maxOfflineHours * 3_600_000) / CATCH_UP_STEP_MS);
    expect(steps).toBeLessThanOrEqual(2_000);
  });
});
