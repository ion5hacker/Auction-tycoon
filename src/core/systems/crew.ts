import { gameDay } from '../day';
import { noop, type System } from './types';

export type CrewAction = { type: 'crew.did'; employeeId: string };

/**
 * Учёт работы штата: сколько дел сотрудник сделал за игровой день (лимит — `work.perDay` роли). Сами дела — обычные
 * действия других систем (оплата, отправка, продажа, поручение, погашение), их запускает game.ts через core/crew/run.ts.
 */
export const crewSystem: System<CrewAction> = (state, action) => {
  if (action?.type !== 'crew.did') return noop(state);
  const day = gameDay(state);
  const done = state.crew.day === day ? state.crew.done : {};
  return { state: { ...state, crew: { day, done: { ...done, [action.employeeId]: (done[action.employeeId] ?? 0) + 1 } } }, events: [] };
};
