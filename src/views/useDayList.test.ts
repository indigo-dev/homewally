import { describe, expect, it } from 'vitest';
import { addDays, dayKey } from '../lib/dates';
import { weeksAround } from './useDayList';

describe('weeks in the phone overview', () => {
  // crosses both clock changes
  const loaded = { from: new Date(2027, 0, 4), weeks: 52 };
  const around = (n: number) => {
    const { from, weeks } = weeksAround(addDays(loaded.from, n * 7), loaded);
    return [dayKey(from), weeks];
  };

  it('renders some weeks before and after the shown one', () => {
    expect(around(10)).toEqual(['2027-02-08', 10]);
    expect(around(30)).toEqual(['2027-06-28', 10]);
  });

  it('stays within what is loaded and always contains the shown week', () => {
    expect(around(0)).toEqual(['2027-01-04', 5]);
    expect(around(51)).toEqual(['2027-11-22', 6]);
    expect(around(-3)).toEqual(['2026-12-14', 5]);
  });
});
