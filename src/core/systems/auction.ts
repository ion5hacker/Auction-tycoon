import { auctionById } from '../../data';
import { addLedger } from '../ledger';
import { meetsRequires } from '../requires';
import { noop, type System } from './types';

export type HallAction = { type: 'hall.join'; hallId: string };

/** Залы: вступление открывает торги в зале. Условия — `requires` зала, взнос — `membershipFee`, платится один раз. */
export const auctionSystem: System<HallAction> = (state, action) => {
  if (action?.type !== 'hall.join') return noop(state);
  const hall = auctionById.get(action.hallId);
  if (!hall || state.halls.joined.includes(hall.id) || !meetsRequires(state, hall.requires) || state.money < hall.membershipFee) return noop(state);
  // В книге учёта взнос идёт вместе с офисными расходами (отдельной статьи пока нет).
  const paid = addLedger({ ...state, money: state.money - hall.membershipFee }, { atMs: state.clock.gameMs, kind: 'office', amount: -hall.membershipFee, carId: hall.id });
  const next = { ...paid, halls: { joined: [...state.halls.joined, hall.id] } };
  return { state: next, events: [{ type: 'hall.joined', hallId: hall.id, fee: hall.membershipFee }, ...(hall.membershipFee > 0 ? [{ type: 'money.changed' as const, delta: -hall.membershipFee }] : [])] };
};
