import { describe, expect, it } from 'vitest';
import type { CalEvent } from '../types';
import { bucketEventsByDay, snapDelta } from './common';

function ev(key: string, start: Date, end: Date, allDay = false): CalEvent {
  return { key, calendarIds: ['c1'], memberIds: ['m1'], title: key, start, end, allDay };
}

describe('bucketEventsByDay', () => {
  const start = new Date(2026, 10, 2, 0, 0);

  it('places multi-day and timed events into overlapping days only', () => {
    const timed = ev('timed', new Date(2026, 10, 3, 14, 0), new Date(2026, 10, 3, 15, 0));
    const multiDay = ev('multi', new Date(2026, 10, 2, 0, 0), new Date(2026, 10, 4, 0, 0), true);
    const midnightZero = ev('zero0', new Date(2026, 10, 3, 0, 0), new Date(2026, 10, 3, 0, 0));
    const outside = ev('out', new Date(2026, 10, 5, 9, 0), new Date(2026, 10, 5, 10, 0));

    const map = bucketEventsByDay([timed, multiDay, midnightZero, outside], start, 3);
    expect(map.get('2026-11-02')?.map((e) => e.key)).toEqual(['multi']);
    expect(map.get('2026-11-03')?.map((e) => e.key)).toEqual(['multi', 'timed']);
    expect(map.get('2026-11-04')).toBeUndefined();
    expect(map.get('2026-11-05')).toBeUndefined();
  });

  it('sorts all-day events first, then ascending by start time', () => {
    const late = ev('late', new Date(2026, 10, 2, 16, 0), new Date(2026, 10, 2, 17, 0));
    const early = ev('early', new Date(2026, 10, 2, 8, 30), new Date(2026, 10, 2, 9, 0));
    const allDay = ev('allday', new Date(2026, 10, 2, 0, 0), new Date(2026, 10, 3, 0, 0), true);

    const map = bucketEventsByDay([late, early, allDay], start, 1);
    expect(map.get('2026-11-02')?.map((e) => e.key)).toEqual(['allday', 'early', 'late']);
  });
});

describe('snapDelta', () => {
  it('computes snapped step delta relative to buffer center and guards invalid sizes', () => {
    expect(snapDelta(500, 100, 5)).toBe(0);
    expect(snapDelta(710, 100, 5)).toBe(2);
    expect(snapDelta(290, 100, 5)).toBe(-2);
    expect(snapDelta(500, 0, 5)).toBe(0);
    expect(snapDelta(Number.NaN, 100, 5)).toBe(0);
  });
});
