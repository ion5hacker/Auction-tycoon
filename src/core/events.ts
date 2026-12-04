import type { CrewWork } from '../schemas/staff';
/** События — единственный способ общения систем друг с другом. */
export type GameEvent =
  | { type: 'lot.won'; lotId: string; modelId: string; price: number }
  /** Игрок выиграл лот, за который торговался соперник (v40): счёт «обошёл» и сюжетные сцены. */
  | { type: 'rival.beaten'; rivalId: string; lotId: string; price: number }
  | { type: 'lot.closed'; lotId: string; status: 'won' | 'lost' | 'unsold' | 'reserve_not_met'; leader: string | null; price: number }
  | { type: 'ship.sent'; carId: string; countryId: string }
  | { type: 'ship.arrived'; shipId: string }
  /** Контейнер ушёл (v45): сколько машин и было ли место свободным. */
  | { type: 'container.sent'; containerId: string; countryId: string; cars: number; full: boolean }
  | { type: 'ship.damaged'; shipId: string; damage: number }
  | { type: 'ship.insured'; shipId: string; amount: number }
  | { type: 'ship.seized'; shipId: string; untilMs: number; fine: number }
  | { type: 'ship.released'; shipId: string; paid: number }
  | { type: 'car.repaired'; carId: string; kind: 'grade' | 'damage' }
  | { type: 'car.sold'; carId: string; dealerId: string; price: number; profit: number }
  | { type: 'fraud.found'; carId: string; dealerId: string; fraud: 'rolled_back_odometer' | 'rebuilt_body' | 'flood' }
  | { type: 'order.done'; orderId: string; carId: string; price: number }
  | { type: 'order.failed'; orderId: string; reason: 'expired' | 'wrong' }
  /** Крупные контракты (v48): предложен, принят (залог уплачен), машина сдана, клиент не принял машину, выполнен, сорван. */
  | { type: 'contract.offered'; contractId: string; templateId: string }
  | { type: 'contract.accepted'; contractId: string; templateId: string }
  | { type: 'contract.delivered'; contractId: string; carId: string; price: number }
  | { type: 'contract.rejected'; contractId: string; carId: string }
  | { type: 'contract.done'; contractId: string; templateId: string; bonus: number; reputation: number }
  | { type: 'contract.failed'; contractId: string; templateId: string; reputation: number }
  | { type: 'loan.taken'; loanId: string; amount: number }
  | { type: 'loan.repaid'; loanId: string; amount: number; closed: boolean }
  | { type: 'loan.capitalized'; loanId: string; amount: number }
  | { type: 'branch.opened'; branchId: string }
  | { type: 'branch.closed'; branchId: string; reason: 'sold' | 'unpaid' }
  | { type: 'fleet.bought'; carrierId: string }
  | { type: 'fleet.lost'; carrierId: string; reason: 'sold' | 'unpaid' }
  | { type: 'warehouse.bought'; warehouseId: string }
  | { type: 'warehouse.closed'; warehouseId: string; reason: 'sold' | 'unpaid' }
  | { type: 'tender.placed'; lotId: string; amount: number }
  | { type: 'quest.done'; questId: string; money: number; xp: number }
  | { type: 'world.started'; eventId: string; target?: string }
  /** Дилер пропал с долгом (событие `vanishDealer`): ожидаемая оплата не придёт. */
  | { type: 'debt.lost'; dealerId: string; carId: string; amount: number }
  | { type: 'world.ended'; eventId: string }
  | { type: 'hall.joined'; hallId: string; fee: number }
  | { type: 'rank.up'; rank: number }
  | { type: 'level.up'; level: number }
  | { type: 'perk.bought'; perkId: string }
  | { type: 'office.changed'; level: number }
  /** Поручение снято: день кончился, лот уже торгуется/закрыт или торги не начались (зал закрыт событием, аккредитация приостановлена). */
  | { type: 'bidder.dropped'; lotId: string; reason: 'day_over' | 'taken' | 'closed'; day: number }
  /** Биддер взял поручение в работу (игровой день лота) — источник нагрузки штата. */
  | { type: 'bidder.took'; lotId: string; day: number }
  | { type: 'staff.hired'; employeeId: string; roleId: string }
  | { type: 'staff.trained'; employeeId: string; level: number }
  /** Штат сделал дело сам (v46): источник строки «Команда» в сводке и отчёте «пока тебя не было». */
  | { type: 'crew.done'; employeeId: string; roleId: string; work: CrewWork; modelId?: string }
  | { type: 'staff.left'; employeeId: string; reason: 'fired' | 'unpaid' | 'office' | 'burnout' | 'poached' }
  /** Сотрудника пытались переманить, удержали премией. */
  | { type: 'staff.retained'; employeeId: string; bonus: number }
  /** Усталость перешла порог `tiredAt`: работает хуже, пока не отдохнёт. */
  | { type: 'staff.tired'; employeeId: string }
  | { type: 'staff.rested'; employeeId: string }
  /** Прибывшая машина оставлена себе — в гараж-коллекцию (v41). */
  | { type: 'car.kept'; carId: string; modelId: string }
  | { type: 'achievement.unlocked'; achievementId: string }
  /** Выполнены все цели наследия Гэна. */
  | { type: 'legacy.completed' }
  /** Компания обанкротилась: просрочка и долг больше имущества (v42). Игра замирает. */
  | { type: 'company.bankrupt'; day: number; debt: number }
  | { type: 'money.changed'; delta: number };

export type GameEventType = GameEvent['type'];
