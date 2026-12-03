import { describe, expect, it } from 'vitest';
import { balance, offices, staffRoleById } from '../../data';
import { dayStartMs } from '../day';
import { applyAction, tickAll } from '../game';
import type { Car } from '../logistics/types';
import { createInitialState, type GameState } from '../state';
import { storageOwed } from '../storage/info';
import { mkLot } from '../testing/bidKit';
import { forecast } from './report';
import { runwayAfterHire, runwayAfterUpgrade, runwayDays, runwayLow, unchargedUpkeep, upkeepPerDay } from './upkeep';

// Прогноз расходов (C2): те же числа, что спишут системы в начале дня.
const D = 10;
const lot = mkLot({ id: 'l', modelId: 'tomowa_hybria', year: 2021, grade: '4', marketPrice: 1_500_000, hidden: { trueGrade: '4', hiddenDefects: [], fraud: null } });
// Прибыла в Россию и стоит с нуля: свой склад в Японии хранение за рубежом не отменяет.
const ship = { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false };
const idleCar: Car = { id: 'c1', lot, price: 1, cost: 600_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived', shipment: ship, idleSinceMs: 0 };
/** Тихий мир ранга 4: офис-этаж, логист и казначей, свой склад, кредит, машина на платном хранении; всё оплачено по день D. */
function world(): GameState {
  const s0 = createInitialState('upkeep', 0);
  let s: GameState = {
    ...s0,
    rank: 4,
    money: 50_000_000,
    office: { ...s0.office, level: 3 },
    events: { active: [], generatedThroughDay: 100_000 },
    rivals: { stats: {}, day: 100_000, recent: [] },
    quests: s0.quests,
    clock: { ...s0.clock, gameMs: dayStartMs(D) + 1 },
    fx: { ...s0.fx, paidThroughDay: 100_000 },
  };
  for (const roleId of ['logistician', 'treasurer']) s = applyAction(s, { type: 'staff.hire', roleId }).state;
  s = { ...s, warehouses: { owned: ['warehouse_toyama'], paidThroughDay: D }, loans: { items: [{ id: 'k', bankId: 'small_bank', principal: 2_000_000, takenAtMs: 0, dueDay: D + 5 }], taken: 1, paidThroughDay: D } };
  return { ...s, staff: { ...s.staff, paidThroughDay: D }, office: { ...s.office, paidThroughDay: D }, garage: [idleCar] };
}

describe('прогноз расходов', () => {
  it('в день: зарплаты, аренда, содержание, проценты, хранение — и списание в начале дня ровно «списываемая» часть', () => {
    const s = world();
    const u = upkeepPerDay(s);
    expect(u.salaries).toBe(staffRoleById.get('logistician')!.salaryPerDay + staffRoleById.get('treasurer')!.salaryPerDay);
    expect(u.rent).toBe(offices[2]!.rentPerDay);
    expect(u.property).toBe(16_000);
    expect(u.interest).toBe(forecast(s).interest);
    expect(u.storage).toBeGreaterThan(0); // машина стоит с нуля — бесплатные дни давно кончились
    expect(u.total).toBe(u.charged + u.storage);
    expect(unchargedUpkeep(s)).toBe(0);
    // Без машины никто из штата ничего не делает: разница денег — только списания начала дня.
    const quiet = { ...s, garage: [] };
    const next = tickAll({ ...quiet, clock: { ...quiet.clock, gameMs: dayStartMs(D + 1) + 1 } }).state;
    expect(quiet.money - next.money).toBe(upkeepPerDay(quiet).charged);
    // Хранение копится на машине ровно на дневную ставку.
    const tomorrow = { ...s, clock: { ...s.clock, gameMs: dayStartMs(D + 1) + 1 } };
    expect(storageOwed(tomorrow) - storageOwed(s)).toBe(u.storage);
  });

  it('не списанные дни: штат работает раньше списаний — на границе дня видно, что сегодня ещё спишется', () => {
    const s = world();
    const late = { ...s, clock: { ...s.clock, gameMs: dayStartMs(D + 2) } };
    expect(unchargedUpkeep(late)).toBe(2 * upkeepPerDay(late).charged);
  });

  it('запас дней: деньги / расходы; после найма и переезда меньше; меньше порога — тревога', () => {
    const s = world();
    const u = upkeepPerDay(s);
    expect(runwayDays(s)).toBe(Math.floor(s.money / u.total));
    expect(runwayDays({ ...createInitialState('x', 0) })).toBeNull(); // расходов нет
    const hire = runwayAfterHire(s, 'buyer')!;
    const role = staffRoleById.get('buyer')!;
    expect(hire).toBe(Math.floor((s.money - role.hireFee) / (u.total + role.salaryPerDay)));
    const move = runwayAfterUpgrade(s)!;
    expect(move).toBe(Math.floor((s.money - offices[3]!.upgradeCost) / (u.total - u.rent + offices[3]!.rentPerDay)));
    expect(runwayLow(balance.finance.runwayWarnDays - 1)).toBe(true);
    expect(runwayLow(balance.finance.runwayWarnDays)).toBe(false);
    expect(runwayLow(null)).toBe(false);
  });
});
