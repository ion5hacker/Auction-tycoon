import { describe, expect, it } from 'vitest';
import { balance } from '../data';
import { monthOfDay } from './day';

describe('игровой календарь', () => {
  it('начинается с calendar.startMonth, месяц — daysPerMonth дней, после декабря — январь', () => {
    const { startMonth, daysPerMonth } = balance.calendar;
    expect(monthOfDay(0)).toBe(startMonth);
    expect(monthOfDay(daysPerMonth - 1)).toBe(startMonth);
    expect(monthOfDay(daysPerMonth)).toBe((startMonth % 12) + 1);
    const months = Array.from({ length: 12 }, (_, i) => monthOfDay(i * daysPerMonth));
    expect([...months].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});
