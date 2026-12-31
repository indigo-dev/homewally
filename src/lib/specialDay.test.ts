import { describe, expect, it } from 'vitest';
import { dayKey } from './dates';
import { easterSunday, specialDay } from './specialDay';

describe('specialDay', () => {
  it('knows the dates of Easter', () => {
    expect([2024, 2025, 2026, 2027, 2038].map((y) => dayKey(easterSunday(y)))).toEqual([
      '2024-03-31',
      '2025-04-20',
      '2026-04-05',
      '2027-03-28',
      '2038-04-25',
    ]);
  });

  it('greets differently on a few days only', () => {
    expect(specialDay(new Date(2026, 11, 31, 16))).toBe('newYearsEve');
    expect(specialDay(new Date(2027, 0, 1))).toBe('newYear');
    expect(specialDay(new Date(2026, 11, 25))).toBe('christmas');
    expect(specialDay(new Date(2027, 2, 29, 23, 30))).toBe('easter');
    expect(specialDay(new Date(2028, 1, 29))).toBe('leapDay');
    let special = 0;
    for (let d = new Date(2027, 0, 1); d.getFullYear() === 2027; d.setDate(d.getDate() + 1)) if (specialDay(d)) special++;
    expect(special).toBe(8);
  });
});
