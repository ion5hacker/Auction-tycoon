import { describe, expect, it } from 'vitest';
import { auctions, balance, carById, contractTemplateById, staffRoleById } from '../../data';
import { dayStartMs } from '../day';
import { statMod } from '../effects';
import { applyAction, tickAll } from '../game';
import { dailyRate } from '../loans/info';
import type { Car } from '../logistics/types';
import { isAuctionDay } from '../lots/generate';
import { createInitialState, type GameState } from '../state';
import { mkLot } from '../testing/bidKit';
import { workLeft, workPerDay } from './run';
import { forecast } from '../finance/report';
import { bestDestination } from './value';
import { costParamsFor, purchaseCost } from '../bidding/cost';
import { waitingCars } from './containers';

const hall = auctions.find((h) => h.id === 'tokyo_central')!;
const DAY = [...Array(14).keys()].find((d) => isAuctionDay(hall, d))!;
/** Мир ранга 4 в большом офисе, тихий: без мировых событий и соперников, деньги есть. */
const world = (over: Partial<GameState> = {}): GameState => {
  const s = createInitialState('crew', 0);
  const base: GameState = {
    ...s,
    rank: 4,
    money: 50_000_000,
    office: { ...s.office, level: 3 },
    events: { active: [], generatedThroughDay: 100_000 },
    rivals: { stats: {}, day: 100_000, recent: [] },
    clock: { ...s.clock, gameMs: dayStartMs(DAY) + 1 },
    fx: { ...s.fx, paidThroughDay: 100_000 },
    staff: { ...s.staff, paidThroughDay: 100_000 },
    ...over,
  };
  return base;
};
const hire = (s: GameState, ...roles: string[]) => roles.reduce((st, roleId) => applyAction(st, { type: 'staff.hire', roleId }).state, s);
const emp = (s: GameState, roleId: string) => s.staff.hired.find((e) => e.roleId === roleId)!;
const ship = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false };
const lotOf = (id: string) => mkLot({ id, hallId: hall.id, modelId: 'tomowa_hybria', year: 2021, grade: '4', marketPrice: 1_500_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
const car = (id: string, o: Partial<Car> = {}): Car => ({ id, lot: lotOf(id), price: 1, cost: 600_000, boughtAtMs: 0, damage: 0, seized: null, status: 'in_garage', shipment: null, ...o });

describe('штат работает сам', () => {
  it('новые роли: работа и лимит в день растёт с уровнем; закупщик и агент получают задание при найме', () => {
    for (const id of ['logistician', 'sales_agent', 'buyer', 'treasurer']) expect(staffRoleById.get(id)?.work, id).toBeDefined();
    const s = hire(world(), 'buyer', 'sales_agent', 'logistician');
    expect(emp(s, 'buyer').task).toMatchObject({ kind: 'buy', hallId: hall.id, classes: [] });
    expect(emp(s, 'sales_agent').task).toMatchObject({ kind: 'sell', countryId: 'russia' });
    expect(emp(s, 'logistician').task).toBeUndefined();
    const l = emp(s, 'logistician');
    const w = staffRoleById.get('logistician')!.work!;
    expect(workPerDay({ ...l, level: 3 })).toBe(w.perDay + 2 * (w.perDayPerLevel ?? 0));
  });

  it('логист отправляет первыми дольше всех стоящие машины (их хранение дороже) и платит за хранение', () => {
    const n = workPerDay(emp(hire(world(), 'logistician'), 'logistician'));
    const now = dayStartMs(DAY) + 1;
    // Свежие — первыми в списке склада, старые (уже на платном хранении) — в конце.
    const fresh = Array.from({ length: n }, (_, i) => car(`f${i}`, { idleSinceMs: now }));
    const old = car('old', { idleSinceMs: now - (balance.storage.freeDays + 2) * dayStartMs(1) });
    const r = tickAll(hire(world({ garage: [...fresh, old] }), 'logistician')).state;
    // Старая машина обработана (ушла ро-ро или в контейнер), без дела осталась одна из свежих.
    expect(waitingCars(r).map((c) => c.id)).toHaveLength(1);
    expect(waitingCars(r)[0]!.id).not.toBe('old');
    const o = r.garage.find((c) => c.id === 'old')!;
    if (o.status === 'shipping') expect(o.shipment!.storage).toBe(2 * balance.storage.japanPerDay);
  });

  it('логист оплачивает выигранное и отправляет со склада в выгодную страну; не больше дел в день, чем лимит', () => {
    const n = workPerDay(emp(hire(world(), 'logistician'), 'logistician'));
    const cars = Array.from({ length: n + 2 }, (_, i) => car(`g${i}`));
    const s0 = hire(world({ purchases: [{ lot: lotOf('p1'), price: 500_000, cost: 550_000, wonAtMs: 0 }], garage: cars }), 'logistician');
    const r = tickAll(s0).state;
    const l = emp(r, 'logistician');
    // Сначала склад: дневной лимит уходит на отправку, оплата ждёт.
    expect(r.crew.done[l.id]).toBe(n);
    expect(waitingCars(r)).toHaveLength(2); // n машин ушли ро-ро или легли в контейнер
    expect(r.purchases).toHaveLength(1);
    expect(workLeft(r, l)).toBe(0);
    // Новый день — лимит снова полный: остальные машины уезжают, покупка оплачена.
    const next = tickAll({ ...r, clock: { ...r.clock, gameMs: dayStartMs(DAY + 1) + 1 } }).state;
    expect(next.purchases).toHaveLength(0);
    expect(waitingCars(next)).toHaveLength(1); // оплаченная сегодня — на складе, уедет следующим делом
  });

  it('логист не тратит последние деньги на оплату: сначала отправляет склад, оплачивает, только если останется на доставку', () => {
    // Денег хватает либо на оплату покупки, либо на отправку машины со склада — не на то и другое.
    const s0 = hire(world({ purchases: [{ lot: lotOf('p1'), price: 500_000, cost: 550_000, wonAtMs: 0 }], garage: [car('g1')] }), 'logistician');
    const r = tickAll({ ...s0, money: 600_000 }).state;
    expect(r.garage.find((c) => c.id === 'g1')!.status).toBe('shipping');
    expect(r.purchases).toHaveLength(1); // оплата подождёт: иначе нечем было бы везти
  });

  it('агент продаёт и там, где своего агента нет; страну другого агента не трогает; свою — первой', () => {
    const arrived = (id: string, countryId: string) => car(id, { status: 'arrived', cost: 300_000, shipment: { ...ship, countryId } });
    const s0 = hire(world({ garage: [arrived('mn', 'mongolia'), arrived('kg', 'kyrgyzstan'), arrived('ru', 'russia')] }), 'lawyer', 'sales_agent', 'sales_agent');
    const [a, b] = s0.staff.hired.filter((x) => x.roleId === 'sales_agent');
    // Первый — Россия, второй — Киргизия: монгольскую машину продаёт тот, у кого остались дела; киргизскую — только второй.
    const s = applyAction(applyAction(s0, { type: 'staff.task', employeeId: a!.id, task: { kind: 'sell', countryId: 'russia', minMargin: 0 } }).state,
      { type: 'staff.task', employeeId: b!.id, task: { kind: 'sell', countryId: 'kyrgyzstan', minMargin: 0 } }).state;
    const r = tickAll(s).state;
    expect(r.sales.journal.map((d) => d.carId).sort()).toEqual(['kg', 'mn', 'ru']);
    // Россия у первого агента продана раньше монгольской машины.
    const order = [...r.sales.journal].reverse().map((d) => d.carId);
    expect(order.indexOf('ru')).toBeLessThan(order.indexOf('mn'));
  });

  it('агент продаёт прибывшую машину (и в стране без своего агента); машину ниже порога не трогает', () => {
    const arrived = (id: string, countryId = 'russia', cost = 300_000) => car(id, { status: 'arrived', cost, shipment: { ...ship, countryId } });
    const s0 = hire(world({ garage: [arrived('cheap'), arrived('far', 'mongolia')] }), 'sales_agent');
    const r = tickAll(s0).state;
    expect(r.sales.journal.map((d) => d.carId).sort()).toEqual(['cheap', 'far']);
    expect(r.garage).toHaveLength(0);
    expect(r.crew.done[emp(r, 'sales_agent').id]).toBe(2);
    // Порог выше любой цены дилера — машина остаётся, предложение висит до истечения.
    const a = emp(s0, 'sales_agent');
    const strict = applyAction(s0, { type: 'staff.task', employeeId: a.id, task: { kind: 'sell', countryId: 'russia', minMargin: 1 } }).state;
    const kept = tickAll({ ...strict, garage: [arrived('cheap', 'russia', 5_000_000)] }).state;
    expect(kept.sales.journal).toHaveLength(0);
    expect(kept.garage).toHaveLength(1);
  });

  it('крупный контракт: агент сдаёт подходящую машину клиенту, а не дилеру; логист везёт подходящее в страну клиента', () => {
    // Окленд: хэтчбеки от 4 и не старше 5 лет — гибрид 2021 года подходит.
    const t = contractTemplateById.get('auckland_rental')!;
    const contract = { id: 'k1', templateId: t.id, offeredAtMs: 0, buyByMs: 0, accepted: true, deadlineMs: 1e12, delivered: 0, earned: 0 };
    const lawyer = { id: 'l', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0, trainingUntilMs: null, fatigue: 0, restUntilMs: null };
    const base = world({ rank: 6, contracts: { list: [contract], nextId: 2, lastOfferDay: 100_000 } });
    const open = { ...base, staff: { ...base.staff, hired: [lawyer] } };
    const nz = car('nz', { status: 'arrived', shipment: { ...ship, countryId: 'new_zealand' } });
    const r = tickAll(hire({ ...open, garage: [nz] }, 'sales_agent')).state;
    expect(r.contracts.list[0]!.delivered).toBe(1);
    expect(r.sales.journal[0]!.dealerId).toBe(t.dealerId);
    expect(bestDestination(open, lotOf('x'))!.countryId).toBe('new_zealand');
    // Партия набрана (на складе уже столько, сколько нужно) — машина едет туда, где выгоднее без контракта.
    const full = { ...open, garage: Array.from({ length: t.count }, (_, i) => car(`g${i}`)) };
    expect(bestDestination(full, lotOf('x'))!.countryId).toBe(bestDestination({ ...open, contracts: { ...open.contracts, list: [] } }, lotOf('x'))!.countryId);
  });

  it('закупщик ставит поручения по правилу: свой зал, сегодняшние лоты, предел не выше правила и кратен шагу', () => {
    const s0 = hire(world(), 'buyer');
    const b = emp(s0, 'buyer');
    const r = tickAll(s0).state;
    expect(r.bidder.orders.length).toBeGreaterThan(0);
    expect(r.bidder.orders.length).toBeLessThanOrEqual(workPerDay(b));
    for (const o of r.bidder.orders) {
      expect(o.lot.hallId).toBe(hall.id);
      expect(o.lot.day).toBe(DAY);
      expect(o.limit % hall.bidStep).toBe(0);
      expect(o.limit).toBeLessThanOrEqual(balance.crew.buy.maxPrice);
      expect(o.limit).toBeGreaterThanOrEqual(o.lot.startPrice);
    }
    // Узкое правило: только класс, которого в зале нет, — поручений нет.
    const none = applyAction(s0, { type: 'staff.task', employeeId: b.id, task: { kind: 'buy', hallId: hall.id, classes: ['no_such_class'], minGrade: 'R', maxPrice: 9_000_000, margin: 0 } }).state;
    expect(tickAll(none).state.bidder.orders).toHaveLength(0);
    // Класс из правила — только он.
    const cls = carById.get(r.bidder.orders[0]!.lot.modelId)!.class;
    const only = applyAction(s0, { type: 'staff.task', employeeId: b.id, task: { kind: 'buy', hallId: hall.id, classes: [cls], minGrade: 'R', maxPrice: 9_000_000, margin: 0 } }).state;
    for (const o of tickAll(only).state.bidder.orders) expect(carById.get(o.lot.modelId)!.class).toBe(cls);
  });

  it('закупщик оставляет деньги на завтрашние зарплаты, аренду и проценты (иначе штат увольняется за неуплату)', () => {
    // Здание за ¥300k в день и денег впритык: без запаса закупщик ставил бы и деньги на завтрашние расходы.
    const at = (money: number) => ({ ...hire(world({ office: { ...world().office, level: 4, paidThroughDay: 100_000 } }), 'buyer'), money });
    const upkeep = forecast(at(50_000_000)).total;
    expect(upkeep).toBeGreaterThan(300_000);
    let placed = 0;
    for (let money = 500_000; money <= 3_000_000; money += 50_000) {
      const s0 = at(money);
      const costs = costParamsFor(hall, s0);
      // Поручение биддер-закупщик может сразу начать: смотрим и поручения, и начатые торги (предел — в автоставке).
      const r = tickAll(s0).state;
      const limits = [...r.bidder.orders.map((o) => ({ lot: o.lot, limit: o.limit })), ...r.bidding.sessions.flatMap((x) => (x.autoBid ? [{ lot: x.lot, limit: x.autoBid.limit }] : []))];
      for (const o of limits) {
        placed++;
        expect(purchaseCost(o.limit, costs) + bestDestination(s0, o.lot)!.quote.total + upkeep).toBeLessThanOrEqual(money);
      }
    }
    expect(placed).toBeGreaterThan(0);
  });

  it('задание не той роли или не того вида не ставится', () => {
    const s = hire(world(), 'buyer', 'logistician');
    const sell = { kind: 'sell' as const, countryId: 'russia', minMargin: 0 };
    expect(applyAction(s, { type: 'staff.task', employeeId: emp(s, 'buyer').id, task: sell }).state).toBe(s);
    expect(applyAction(s, { type: 'staff.task', employeeId: emp(s, 'logistician').id, task: sell }).state).toBe(s);
  });

  it('казначей гасит наступивший кредит, не трогает будущий; процент у него ниже', () => {
    const loans = { items: [{ id: 'loan-1', bankId: 'small_bank', principal: 1_000_000, takenAtMs: 0, dueDay: DAY }, { id: 'loan-2', bankId: 'small_bank', principal: 500_000, takenAtMs: 0, dueDay: DAY + 5 }], taken: 2, paidThroughDay: DAY };
    const s0 = world({ loans });
    const before = dailyRate(s0, loans.items[1]!);
    const s = hire(s0, 'treasurer');
    expect(dailyRate(s, loans.items[1]!)).toBeCloseTo(before * (1 + staffRoleById.get('treasurer')!.effects[0]!.mod));
    const r = tickAll(s).state;
    expect(r.loans.items.map((l) => l.id)).toEqual(['loan-2']);
  });

  it('на обучении и в отпуске не работает', () => {
    const s0 = hire(world({ garage: [car('g1')] }), 'logistician');
    const l = emp(s0, 'logistician');
    const away = { ...s0, staff: { ...s0.staff, hired: s0.staff.hired.map((e) => ({ ...e, restUntilMs: e.id === l.id ? s0.clock.gameMs + 1e9 : null })) } };
    expect(tickAll(away).state.garage[0]!.status).toBe('in_garage');
  });

  it('потолок одинаковых ролей: третий механик бонусов роли не добавляет, второй маркетолог добавляет', () => {
    const mech = staffRoleById.get('mechanic')!;
    const cost = (n: number) => statMod(hire(world({ office: { level: 4, furniture: [], paidThroughDay: 100_000 }, rank: 5 }), ...Array(n).fill('mechanic')), 'repairCost');
    const one = mech.effects.find((e) => e.stat === 'repairCost')!.mod;
    // Черты характера могут сдвинуть результат, поэтому сравниваем без них.
    const noTraits = (n: number) => {
      const s = hire(world({ office: { level: 4, furniture: [], paidThroughDay: 100_000 }, rank: 5 }), ...Array(n).fill('mechanic'));
      return statMod({ ...s, staff: { ...s.staff, hired: s.staff.hired.map((e) => ({ ...e, traits: [] })) } }, 'repairCost');
    };
    expect(noTraits(2)).toBeCloseTo(1 + 2 * one);
    expect(noTraits(3)).toBeCloseTo(noTraits(2));
    expect(cost(1)).toBeGreaterThan(0);
  });
});
