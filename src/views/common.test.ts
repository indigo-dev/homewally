import { describe, expect, it } from 'vitest';
import type { CalEvent, Member } from '../types';
import { bucketEventsByDay, rebasedScrollPos, scaledScrollPos, snapDelta } from './common';
import {
  initialDraftRange,
  layoutDay,
  MIN_EVENT_PX,
  MIN_SCHOOL_PX,
  minutesToHm,
  updateDraftRange,
  type DayBlock,
  type SchoolBand,
} from './TimeGridView';
import { onCalendarRequest, requestCalendar } from '../lib/calendarNav';
import { FIVE_MIN_STEPS, formatHm, minuteOptionsFor, splitHm } from '../components/EventEditor';

function ev(key: string, start: Date, end: Date, allDay = false, extra: Partial<CalEvent> = {}): CalEvent {
  return { key, calendarIds: ['c1'], memberIds: ['m1'], title: key, start, end, allDay, ...extra };
}

function schoolBand(id: string, name: string, start: string, end: string): SchoolBand {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const member: Member = { id, name, color: '#3b82f6', avatar: { type: 'initials' } };
  return { member, startMin: sh * 60 + sm, endMin: eh * 60 + em, start, end };
}

/** Verifies that NO two blocks overlap in rendered pixels (both horizontally and vertically). */
function assertNoRenderedOverlap(blocks: readonly DayBlock[], pxPerMin: number) {
  const boxes = blocks.map((b) => {
    const minPx = b.kind === 'school' ? MIN_SCHOOL_PX : MIN_EVENT_PX;
    const topPx = b.top * pxPerMin + 1;
    const heightPx = Math.max(minPx, (b.bottom - b.top) * pxPerMin - 2);
    return {
      id: b.kind === 'school' ? `school:${b.band.member.id}` : b.e.key,
      topPx,
      bottomPx: topPx + heightPx,
      leftFrac: b.col / b.cols,
      rightFrac: (b.col + b.span) / b.cols,
    };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const vOverlap = a.topPx < b.bottomPx - 0.001 && b.topPx < a.bottomPx - 0.001;
      const hOverlap = a.leftFrac < b.rightFrac - 0.001 && b.leftFrac < a.rightFrac - 0.001;
      expect(vOverlap && hOverlap, `Rendered overlap between ${a.id} and ${b.id} at pxPerMin=${pxPerMin}`).toBe(false);
    }
  }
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

  it('scales scroll position proportionally when stepPx changes without an anchor shift', () => {
    expect(scaledScrollPos(1800, 90, 99)).toBeCloseTo(1980, 6);
    expect(scaledScrollPos(900, 90, 81)).toBeCloseTo(810, 6);
    expect(scaledScrollPos(500, 0, 100)).toBe(500);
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

describe('layoutDay & calendarNav event deep-link', () => {
  const winStart = new Date(2026, 10, 2, 6, 0);
  const winEnd = new Date(2026, 10, 2, 22, 0);

  it('groups narrow parallel appointments but preserves school bands and sequential appointments', () => {
    const at = (h: number, m = 0) => new Date(2026, 10, 2, h, m);
    const events = [ev('a', at(10), at(11)), ev('b', at(10, 15), at(11, 15)), ev('c', at(12), at(13))];
    expect(layoutDay(events, winStart, winEnd, [], 1, 160)).toMatchObject([{ parallel: 2, top: 240, bottom: 315 }, { e: { key: 'c' } }]);
    expect(layoutDay(events, winStart, winEnd, [], 1, 400)).toHaveLength(3);
    expect(layoutDay(events, winStart, winEnd, [schoolBand('kid', 'Mia', '08:00', '13:00')], 1, 160)).toHaveLength(4);
  });

  it('places school bands and timed events from all sources side by side without overlapping', () => {
    const schools = [schoolBand('kid-mia', 'Mia', '08:00', '13:15'), schoolBand('kid-leo', 'Leo', '08:00', '12:30')];
    const events: CalEvent[] = [
      ev('med:2026-11-02|m1|08:00', new Date(2026, 10, 2, 8, 0), new Date(2026, 10, 2, 8, 30), false, { sourceModuleId: 'meds' }),
      ev('ics-meeting|1', new Date(2026, 10, 2, 9, 0), new Date(2026, 10, 2, 10, 30)),
      ev('local:doc:2026-11-02', new Date(2026, 10, 2, 10, 0), new Date(2026, 10, 2, 11, 0), false, { localId: 'doc' }),
      ev('todo-rem:1', new Date(2026, 10, 2, 11, 30), new Date(2026, 10, 2, 12, 0), false, { sourceModuleId: 'pinboard' }),
      ev('waste-rem:2026-11-02', new Date(2026, 10, 2, 18, 0), new Date(2026, 10, 2, 18, 30), false, { sourceModuleId: 'waste' }),
    ];

    const placed = layoutDay(events, winStart, winEnd, schools, 1);
    expect(placed).toHaveLength(7);

    // Every overlapping block (including school bands + meds + ICS + local + todo) must sit side by side
    assertNoRenderedOverlap(placed, 1);

    const mia = placed.find((b) => b.kind === 'school' && b.band.member.id === 'kid-mia')!;
    const leo = placed.find((b) => b.kind === 'school' && b.band.member.id === 'kid-leo')!;
    const meds = placed.find((b) => b.kind === 'event' && b.e.sourceModuleId === 'meds')!;
    const waste = placed.find((b) => b.kind === 'event' && b.e.sourceModuleId === 'waste')!;

    // School bands and morning meds share a cluster of 4 columns (2 schools + 2 overlapping appointments at 10:00),
    // and morning meds cleanly expands across the two free right-hand columns (span = 2)
    expect(mia.cols).toBe(4);
    expect(leo.cols).toBe(4);
    expect(new Set([mia.col, leo.col, meds.col]).size).toBe(3);
    expect(meds.span).toBe(2);

    // Separate evening reminder gets full width (cols = 1, span = 1)
    expect(waste.cols).toBe(1);
    expect(waste.span).toBe(1);
  });

  it('prevents visual pixel overlap for short back-to-back events even when zoomed far out', () => {
    const events: CalEvent[] = [
      ev('med-1', new Date(2026, 10, 2, 8, 0), new Date(2026, 10, 2, 8, 15), false, { sourceModuleId: 'meds' }),
      ev('todo-1', new Date(2026, 10, 2, 8, 25), new Date(2026, 10, 2, 8, 40), false, { sourceModuleId: 'pinboard' }),
      ev('study-1', new Date(2026, 10, 2, 8, 45), new Date(2026, 10, 2, 9, 0), false, { sourceModuleId: 'study' }),
      ev('local-1', new Date(2026, 10, 2, 9, 5), new Date(2026, 10, 2, 9, 20), false, { localId: 'l1' }),
    ];

    // At hourHeight = 24px (pxPerMin = 0.4), MIN_EVENT_PX = 16px occupies 45 visual minutes -> must split side by side!
    const zoomedOut = layoutDay(events, winStart, winEnd, [], 24 / 60);
    assertNoRenderedOverlap(zoomedOut, 24 / 60);
    expect(zoomedOut[0].cols).toBeGreaterThan(1);

    // Across all realistic zoom heights (20px/h to 240px/h), zero pixel overlap holds
    for (const hourHeight of [20, 24, 30, 40, 52, 60, 120, 240]) {
      const ppm = hourHeight / 60;
      const blocks = layoutDay(events, winStart, winEnd, [schoolBand('k1', 'Mia', '08:00', '13:00')], ppm);
      assertNoRenderedOverlap(blocks, ppm);
    }
  });

  it('handles out-of-window, zero-duration, and simultaneous multi-source events without overlapping', () => {
    const events: CalEvent[] = [
      ev('early-ics', new Date(2026, 10, 2, 4, 0), new Date(2026, 10, 2, 5, 0)),
      ev('start-local', new Date(2026, 10, 2, 6, 0), new Date(2026, 10, 2, 6, 0), false, { localId: 'z0' }),
      ev('late-a', new Date(2026, 10, 2, 22, 30), new Date(2026, 10, 2, 23, 0)),
      ev('late-b', new Date(2026, 10, 2, 21, 50), new Date(2026, 10, 2, 22, 15), false, { sourceModuleId: 'birthdays' }),
    ];

    const placed = layoutDay(events, winStart, winEnd, [], 48 / 60);
    expect(placed).toHaveLength(4);
    assertNoRenderedOverlap(placed, 48 / 60);

    const early = placed.find((b) => b.kind === 'event' && b.e.key === 'early-ics')!;
    const startLocal = placed.find((b) => b.kind === 'event' && b.e.key === 'start-local')!;
    expect(early.cols).toBe(2);
    expect(early.col).not.toBe(startLocal.col);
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
