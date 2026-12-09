import { describe, expect, it } from 'vitest';
import type { CalEvent } from '../types';
import { bucketEventsByDay, rebasedScrollPos, snapDelta } from './common';
import { computeSchoolTagPlacement, initialDraftRange, minutesToHm, updateDraftRange } from './TimeGridView';
import { onCalendarRequest, requestCalendar } from '../lib/calendarNav';
import { FIVE_MIN_STEPS, formatHm, minuteOptionsFor, splitHm } from '../components/EventEditor';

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

  it('rebases scroll position relatively to preserve ongoing scroll motion', () => {
    expect(rebasedScrollPos(640, 1, 100, 5)).toBe(540);
    expect(rebasedScrollPos(360, -1, 100, 5)).toBe(460);
    expect(rebasedScrollPos(500, 0, 100, 5)).toBe(500);
    expect(rebasedScrollPos(80, 2, 100, 5)).toBe(0);
  });
});

describe('time-grid long-press draft helpers', () => {
  it('snaps initial 1-hour block to 15-min grid and clamps to window', () => {
    expect(initialDraftRange(2, 134, 6 * 60, 22 * 60)).toEqual({
      dayIndex: 2,
      startMin: 8 * 60,
      endMin: 9 * 60,
    });
    expect(initialDraftRange(0, -20, 6 * 60, 22 * 60)).toEqual({
      dayIndex: 0,
      startMin: 6 * 60,
      endMin: 7 * 60,
    });
    expect(initialDraftRange(1, 15.8 * 60, 6 * 60, 22 * 60)).toEqual({
      dayIndex: 1,
      startMin: 21 * 60 + 30,
      endMin: 22 * 60,
    });
  });

  it('updates draft range in 15-min steps when dragging down or up with 30-min minimum', () => {
    const anchor = 10 * 60;
    expect(updateDraftRange(anchor, 1, 11 * 60 + 22, 6 * 60, 22 * 60)).toEqual({
      dayIndex: 1,
      startMin: 10 * 60,
      endMin: 11 * 60 + 15,
    });
    expect(updateDraftRange(anchor, 1, 10 * 60 + 5, 6 * 60, 22 * 60)).toEqual({
      dayIndex: 1,
      startMin: 10 * 60,
      endMin: 10 * 60 + 30,
    });
    expect(updateDraftRange(anchor, 1, 9 * 60 - 7, 6 * 60, 22 * 60)).toEqual({
      dayIndex: 1,
      startMin: 9 * 60,
      endMin: 10 * 60,
    });
  });

  it('formats minutes as HH:MM and preserves 5-minute steps in EventEditor helpers', () => {
    expect(minutesToHm(14 * 60 + 15)).toBe('14:15');
    expect(FIVE_MIN_STEPS).toHaveLength(12);
    expect(FIVE_MIN_STEPS).toEqual(['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']);
    expect(splitHm('9:05')).toEqual({ hour: '09', minute: '05' });
    expect(formatHm('14', '35')).toBe('14:35');
    expect(minuteOptionsFor('15')).toEqual(FIVE_MIN_STEPS);
    expect(minuteOptionsFor('17')).toContain('17');
  });
});

describe('computeSchoolTagPlacement & calendarNav event deep-link', () => {
  it('keeps school tag at top when unobstructed and slides below an overlapping morning medication event', () => {
    expect(computeSchoolTagPlacement(120, 300, 0, 1, [])).toEqual({ top: 3, elevated: false });
    // Medication at 08:00 (topPx=121..151) overlaps the top of school band (120..420)
    const shifted = computeSchoolTagPlacement(120, 300, 0, 1, [{ topPx: 121, bottomPx: 151, leftFrac: 0, rightFrac: 1 }]);
    expect(shifted).toEqual({ top: 35, elevated: false });
    // Non-overlapping horizontal column leaves tag at top
    expect(computeSchoolTagPlacement(120, 300, 0, 0.5, [{ topPx: 121, bottomPx: 151, leftFrac: 0.5, rightFrac: 1 }])).toEqual({
      top: 3,
      elevated: false,
    });
    // Entire band covered -> docks neatly above the band as an elevated tag
    const fullCover = computeSchoolTagPlacement(120, 60, 0, 1, [{ topPx: 120, bottomPx: 185, leftFrac: 0, rightFrac: 1 }]);
    expect(fullCover).toEqual({ top: -27, elevated: true });
  });

  it('delivers event requests through calendarNav for clickable reminder banners', () => {
    const sample = ev('med-1', new Date(2026, 10, 2, 8, 0), new Date(2026, 10, 2, 8, 30));
    let received: CalEvent | undefined;
    requestCalendar({ date: sample.start, event: sample });
    const unsub = onCalendarRequest((r) => {
      received = r.event;
    });
    unsub();
    expect(received?.key).toBe('med-1');
  });
});
