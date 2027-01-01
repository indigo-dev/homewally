import { describe, expect, it } from 'vitest';
import {
  clearDonePinboardNotes,
  setPinboardNoteDone,
  savePinboardPositions,
  expandPinboardEvents,
  pinboardReminderEvents,
  prunePinboardNotesMember,
  prunePinboardFactsMember,
  pinboardFacts,
  upsertPinboardFact,
  removePinboardFact,
  newPinboardFact,
  pinboardNotes,
  type PinboardNote,
} from './pinboard';
import { getCalendarProviders } from '../modules/calendarProviders';

describe('pinboard calendar & morning reminder provider', () => {
  const sample: PinboardNote[] = [
    { id: 't1', text: 'Steuer abgeben', memberIds: ['m1'], due: '2026-06-10', done: false, createdAt: 1 },
    { id: 't2', text: 'Blumen gießen', memberIds: ['m1'], due: '2026-06-10', done: false, createdAt: 2 },
    { id: 't3', text: 'Schon fertig', memberIds: ['m1'], due: '2026-06-10', done: true, createdAt: 3 },
    { id: 't4', text: 'Ohne Datum', memberIds: ['m1'], done: false, createdAt: 4 },
  ];
  const range = { start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) };

  it('keeps unassigned and shared tasks when removing a member', () => {
    pinboardNotes.set([sample[0], { ...sample[1], memberIds: ['m1', 'm2'] }]);
    prunePinboardNotesMember('m1');
    pinboardNotes.reload();
    expect(pinboardNotes.get().map((item) => [item.id, item.memberIds])).toEqual([
      ['t1', []],
      ['t2', ['m2']],
    ]);
  });

  it('expands open due tasks as all-day calendar events and skips done/undated ones', () => {
    const events = expandPinboardEvents(sample, { showInCalendar: true, remindMorning: false, remindTime: '09:00' }, range);
    expect(events).toHaveLength(2);
    expect(events.every((e) => e.allDay && e.sourceModuleId === 'pinboard')).toBe(true);
    expect(events[0].memberIds).toEqual(['m1']);
  });

  it('adds a grouped timed morning reminder event when remindMorning is enabled', () => {
    const events = expandPinboardEvents(sample, { showInCalendar: true, remindMorning: true, remindTime: '08:30' }, range);
    expect(events).toHaveLength(3);
    const rem = events.find((e) => !e.allDay);
    expect(rem).toBeDefined();
    expect(rem!.start.getHours()).toBe(8);
    expect(rem!.start.getMinutes()).toBe(30);
    expect(rem!.memberIds).toEqual(['m1']);
  });

  it('reminds in the morning without showing the notes in the calendar', () => {
    const quiet = { showInCalendar: false, remindMorning: true, remindTime: '09:00' };
    expect(pinboardReminderEvents(sample, quiet, range).map((e) => e.start.getHours())).toEqual([9]);
    expect(pinboardReminderEvents(sample, { ...quiet, remindMorning: false }, range)).toEqual([]);
  });

  it('returns nothing when showInCalendar is disabled and registers as a calendar provider', () => {
    expect(expandPinboardEvents(sample, { showInCalendar: false, remindMorning: true, remindTime: '09:00' }, range)).toEqual([]);
    expect(getCalendarProviders().some((p) => p.moduleId === 'pinboard')).toBe(true);
  });
});

describe('shared tasks and local board positions', () => {
  const item: PinboardNote = { id: 'a', text: 'Task', memberIds: ['m1', 'm2'], done: true, createdAt: 0 };
  it('only removes confirmed IDs that are still done', () => {
    pinboardNotes.set([item, { ...item, id: 'b' }, { ...item, id: 'c', memberIds: ['m2'] }]);
    expect(setPinboardNoteDone('b', false)).toBe(true);
    expect(setPinboardNoteDone('b', false)).toBe(false);
    clearDonePinboardNotes(new Set(['a', 'b']));
    expect(pinboardNotes.get().map((t) => t.id)).toEqual(['b', 'c']);
    expect(setPinboardNoteDone('a', true)).toBe(false);
    expect(setPinboardNoteDone('b', true)).toBe(true);
    expect(setPinboardNoteDone('b', true)).toBe(false);
    expect(pinboardNotes.get()[0].done).toBe(true);
  });
  it('keeps old coordinates and individual layouts independent, removes orphaned scopes', () => {
    pinboardNotes.restore([{ ...item, done: false, x: 42, y: 16 }]);
    for (const key of ['wide', 'phone', 'wide:m1', 'portrait:m2']) savePinboardPositions(key, { a: { x: key.length, y: 0, size: 1 } });
    prunePinboardNotesMember('m1');
    pinboardNotes.reload();
    expect(pinboardNotes.get()[0]).toMatchObject({ x: 42, y: 16, memberIds: ['m2'] });
    expect(Object.keys(pinboardNotes.get()[0].boards!)).toEqual(['wide', 'phone', 'portrait:m2']);
    setPinboardNoteDone('a', true);
    setPinboardNoteDone('a', false);
    expect(pinboardNotes.get()[0].boards?.phone.returning).toBe(true);
  });
});

describe('permanent pinboard facts', () => {
  it('creates, updates, removes, masks codes by default, and prunes removed members', () => {
    pinboardFacts.restore([]);
    const codeFact = newPinboardFact('codes', ['m1', 'm2']);
    expect(codeFact.masked).toBe(true);
    upsertPinboardFact({ ...codeFact, title: ' Fahrradschloss ', value: ' 4829 ', note: ' Keller ' });
    expect(pinboardFacts.get()).toHaveLength(1);
    expect(pinboardFacts.get()[0]).toMatchObject({
      category: 'codes',
      title: 'Fahrradschloss',
      value: '4829',
      note: 'Keller',
      masked: true,
      memberIds: ['m1', 'm2'],
    });

    prunePinboardFactsMember('m1');
    pinboardFacts.reload();
    expect(pinboardFacts.get()[0].memberIds).toEqual(['m2']);

    pinboardFacts.restore([{ id: 'f1', category: 'unknown', title: 'Sattel', value: '13 cm', memberIds: [] }]);
    expect(pinboardFacts.get()[0].category).toBe('misc');

    removePinboardFact('f1');
    expect(pinboardFacts.get()).toEqual([]);
  });
});
