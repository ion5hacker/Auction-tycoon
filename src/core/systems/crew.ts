import { balance } from '../../data';
import type { CrewState, CrewWork } from '../../schemas/staff';
import { gameDay } from '../day';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type CrewAction =
  | { type: 'crew.did'; employeeId: string }
  /** Штат довёл дело до результата (оплатил, отправил, продал…): итог дня, лента и событие `crew.done`. */
  | { type: 'crew.done'; employeeId: string; work: CrewWork; modelId?: string };

const ZERO: CrewState['work'] = { order: 0, pay: 0, ship: 0, sell: 0, repay: 0 };

/** Счётчики за сегодня: наступил новый игровой день — дела и итоги с нуля (лента остаётся). */
const today = (state: GameState): CrewState => {
  const day = gameDay(state);
  return state.crew.day === day ? state.crew : { ...state.crew, day, done: {}, work: ZERO };
};

/**
 * Учёт работы штата: сколько дел сотрудник сделал за игровой день (лимит — `work.perDay` роли), итоги дня по видам дел и
 * лента последних дел. Сами дела — обычные действия других систем (оплата, отправка, продажа, поручение, погашение), их
 * запускает game.ts через core/crew/run.ts; эта система только считает и сообщает событием `crew.done`.
 */
export const crewSystem: System<CrewAction> = (state, action) => {
  if (action?.type === 'crew.did') {
    const crew = today(state);
    return { state: { ...state, crew: { ...crew, done: { ...crew.done, [action.employeeId]: (crew.done[action.employeeId] ?? 0) + 1 } } }, events: [] };
  }
  if (action?.type === 'crew.done') {
    const e = state.staff.hired.find((x) => x.id === action.employeeId);
    if (!e) return noop(state);
    const crew = today(state);
    const entry = { atMs: state.clock.gameMs, employeeId: e.id, roleId: e.roleId, work: action.work, ...(action.modelId ? { modelId: action.modelId } : {}) };
    const next = { ...crew, work: { ...crew.work, [action.work]: crew.work[action.work] + 1 }, log: [entry, ...crew.log].slice(0, balance.crew.logSize) };
    return { state: { ...state, crew: next }, events: [{ type: 'crew.done', employeeId: e.id, roleId: e.roleId, work: action.work, ...(action.modelId ? { modelId: action.modelId } : {}) }] };
  }
  return noop(state);
};
