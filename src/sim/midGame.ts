import { applyAction } from '../core/game';
import { createInitialState, type GameState } from '../core/state';
import { playSmartDay, SMART_STRATEGY } from './smart';

/** Штат сверх того, что нанимает сам бот: экран «Штат» полон, команда работает. Кого некуда посадить — пропускается. */
const CREW = ['logistician', 'buyer', 'sales_agent', 'mechanic', 'treasurer', 'marketer', 'translator'];
/** Сколько дней бот может доиграть сверх заданных, пока не появятся машина на складе и заказы. */
const EXTRA_DAYS = 30;

const ready = (s: GameState) => s.garage.some((c) => c.status === 'in_garage') && s.orders.open.length > 0;

/**
 * Середина партии для проверки вёрстки в смоуке (scripts/smoke.mjs): умный бот играет `days` дней — и дальше, пока на складе
 * не останется машина, а у дилеров не будет заказов, — потом нанимает штат и берёт кредит. Так на экранах есть длинные строки:
 * заказы, кредит со сроком, коллекция, филиалы. Обучение и сюжет закрыты, чтобы не заслоняли экраны.
 * Детерминировано: те же сид и дни — тот же сейв.
 */
export function midGame(seed = 'mid', days = 90): GameState {
  let s = createInitialState(seed, 0);
  for (let d = 0; d < days || (!ready(s) && d < days + EXTRA_DAYS); d++) s = playSmartDay(s, d, SMART_STRATEGY);
  for (const roleId of CREW) s = applyAction(s, { type: 'staff.hire', roleId }).state;
  s = applyAction(s, { type: 'loan.take', bankId: 'small_bank', amount: 500_000 }).state;
  return { ...s, tutorial: { ...s.tutorial, skipped: true }, story: { ...s.story, queue: [] } };
}
