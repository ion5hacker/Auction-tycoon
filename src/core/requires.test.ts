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
  it('сотрудники и офис пока не выдаются — требование не выполнено', () => {
    expect(meetsRequires(s, { staff: ['lawyer'] })).toBe(false);
    expect(meetsRequires(s, { officeLevel: 1 })).toBe(true);
    expect(meetsRequires(s, { officeLevel: 2 })).toBe(false);
  });
  it('условия складываются (И)', () => expect(meetsRequires(s, { rank: 1, money: 1, staff: ['x'] })).toBe(false));
});
