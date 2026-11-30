import { balance, furnitureById, offices } from '../../data';
import { dayOf } from '../clock';
import type { GameEvent } from '../events';
import { addLedger } from '../ledger';
import { currentOffice, nextOffice } from '../office/info';
import { meetsRequires } from '../requires';
import type { GameState } from '../state';
import { noop, type System } from './types';

export type OfficeAction =
  | { type: 'office.upgrade' }
  | { type: 'office.buy'; furnitureId: string }
  | { type: 'office.sell'; furnitureId: string }
  | { type: 'office.tick' };

const dayMs = (): number => balance.dayLengthMinutes * 60_000;
const charge = (s: GameState, amount: number, atMs: number, ref: string): GameState =>
  addLedger({ ...s, money: s.money - amount }, { atMs, kind: 'office', amount: -amount, carId: ref });

export type UpgradeBlock = 'max' | 'locked' | 'funds';
export type BuyBlock = 'unknown' | 'owned' | 'locked' | 'slots' | 'funds';

export function upgradeBlock(state: GameState): UpgradeBlock | null {
  const next = nextOffice(state);
  if (!next) return 'max';
  if (!meetsRequires(state, next.requires)) return 'locked';
  if (state.money < next.upgradeCost) return 'funds';
  return null;
}

export function buyBlock(state: GameState, furnitureId: string): BuyBlock | null {
  const f = furnitureById.get(furnitureId);
  if (!f) return 'unknown';
  if (state.office.furniture.includes(furnitureId)) return 'owned';
  if (!meetsRequires(state, f.requires)) return 'locked';
  if (state.office.furniture.length >= currentOffice(state).furnitureSlots) return 'slots';
  if (state.money < f.cost) return 'funds';
  return null;
}

/**
 * Офис: переезд на следующий уровень, мебель и аренда. Аренда списывается в начале каждого игрового дня
 * (в том числе за офлайн-дни); не хватило денег — офис понижается на уровень, лишняя мебель убирается.
 * Лишних сотрудников после понижения увольняет система штата (`staff.tick`), у каждой системы свой инвариант.
 */
export const officeSystem: System<OfficeAction> = (state, action) => {
  const now = state.clock.gameMs;
  switch (action?.type) {
    case 'office.upgrade': {
      if (upgradeBlock(state)) return noop(state);
      const next = nextOffice(state)!;
      const s = charge({ ...state, office: { ...state.office, level: next.level, paidThroughDay: Math.max(state.office.paidThroughDay, dayOf(now, dayMs())) } }, next.upgradeCost, now, next.id);
      return { state: s, events: [{ type: 'money.changed', delta: -next.upgradeCost }, { type: 'office.changed', level: next.level }] };
    }
    case 'office.buy': {
      if (buyBlock(state, action.furnitureId)) return noop(state);
      const f = furnitureById.get(action.furnitureId)!;
      const s = charge({ ...state, office: { ...state.office, furniture: [...state.office.furniture, f.id] } }, f.cost, now, f.id);
      return { state: s, events: [{ type: 'money.changed', delta: -f.cost }] };
    }
    case 'office.sell': {
      const f = furnitureById.get(action.furnitureId);
      if (!f || !state.office.furniture.includes(f.id)) return noop(state);
      const refund = Math.round(f.cost * balance.office.refundShare);
      const s = charge({ ...state, office: { ...state.office, furniture: state.office.furniture.filter((x) => x !== f.id) } }, -refund, now, f.id);
      return { state: s, events: [{ type: 'money.changed', delta: refund }] };
    }
    case 'office.tick': {
      const today = dayOf(now, dayMs());
      if (today <= state.office.paidThroughDay) return noop(state);
      let s = state;
      const events: GameEvent[] = [];
      for (let day = state.office.paidThroughDay + 1; day <= today; day++) {
        const rent = currentOffice(s).rentPerDay;
        if (rent === 0) continue;
        if (s.money >= rent) {
          s = charge(s, rent, day * dayMs(), currentOffice(s).id);
          events.push({ type: 'money.changed', delta: -rent });
        } else {
          const level = Math.max(1, s.office.level - 1);
          const slots = offices[level - 1]!.furnitureSlots;
          s = { ...s, office: { ...s.office, level, furniture: s.office.furniture.slice(0, slots) } };
          events.push({ type: 'office.changed', level });
        }
      }
      // На бесплатном уровне платить нечего: пустой тик не меняет состояние.
      if (s === state && currentOffice(state).rentPerDay === 0) return noop(state);
      return { state: { ...s, office: { ...s.office, paidThroughDay: today } }, events };
    }
  }
  return noop(state);
};
