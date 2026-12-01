import { describe, it, expect } from 'vitest';
import { meetsRequires } from './requires';
import { createInitialState } from './state';

const s = createInitialState('r', 0);

describe('meetsRequires', () => {
  it('пустое условие выполнено', () => expect(meetsRequires(s, {})).toBe(true));
  it('ранг', () => {
    expect(meetsRequires(s, { rank: 1 })).toBe(true);
    expect(meetsRequires(s, { rank: 2 })).toBe(false);
    expect(meetsRequires({ ...s, rank: 3 }, { rank: 3 })).toBe(true);
  });
  it('деньги', () => {
    expect(meetsRequires(s, { money: s.money })).toBe(true);
    expect(meetsRequires(s, { money: s.money + 1 })).toBe(false);
  });
  it('сотрудники: нужна нанятая роль', () => {
    expect(meetsRequires(s, { staff: ['lawyer'] })).toBe(false);
    const hired = { id: 'lawyer-1', roleId: 'lawyer', level: 1, traits: [], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null};
    const withLawyer = { ...s, staff: { ...s.staff, hired: [hired] } };
    expect(meetsRequires(withLawyer, { staff: ['lawyer'] })).toBe(true);
    expect(meetsRequires(withLawyer, { staff: ['lawyer', 'bidder'] })).toBe(false);
  });
  it('уровень офиса', () => {
    expect(meetsRequires(s, { officeLevel: 1 })).toBe(true);
    expect(meetsRequires(s, { officeLevel: 2 })).toBe(false);
    expect(meetsRequires({ ...s, office: { ...s.office, level: 3 } }, { officeLevel: 2 })).toBe(true);
  });
  it('условия складываются (И)', () => expect(meetsRequires(s, { rank: 1, money: 1, officeLevel: 2 })).toBe(false));
});
