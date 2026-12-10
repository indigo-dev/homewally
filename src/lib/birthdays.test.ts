import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  addGiftIdea,
  archiveGiftIdea,
  birthdaySettingsStore,
  birthdays,
  cycleGiftStatus,
  expandBirthdays,
  nextBirthdayInfo,
  sortBirthdaysUpcoming,
  type Birthday,
} from './birthdays';
import { getCalendarProviders } from '../modules/calendarProviders';

describe('birthdays Mini-App logic', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    birthdays.set([]);
  });

  it('expands yearly birthdays and clamps Feb 29 in non-leap years', () => {
    const items: Birthday[] = [
      { id: '1', name: 'Oma', month: 5, day: 14, year: 1950, createdAt: 1 },
      { id: '2', name: 'Schaltjahr', month: 2, day: 29, createdAt: 2 },
    ];
    const events = expandBirthdays(items, { start: new Date(2026, 0, 1), end: new Date(2027, 0, 1) });
    expect(events).toHaveLength(2);
    expect(events[0].birthdayAge).toBe(76);
    expect(events[0].sourceModuleId).toBe('birthdays');
    expect(events[1].start.getMonth()).toBe(1);
    expect(events[1].start.getDate()).toBe(28);
  });

  it('expands enabled celebrations into timed calendar events with location and skips disabled ones', () => {
    const items: Birthday[] = [
      {
        id: '1',
        name: 'Mia',
        month: 6,
        day: 10,
        year: 2018,
        celebration: {
          date: '2026-06-13',
          startTime: '15:00',
          endTime: '18:00',
          location: 'Garten',
          note: 'Kuchen',
          showInCalendar: true,
        },
        createdAt: 1,
      },
      {
        id: '2',
        name: 'Ben',
        month: 6,
        day: 20,
        celebration: {
          date: '2026-06-21',
          showInCalendar: false,
        },
        createdAt: 2,
      },
    ];
    const events = expandBirthdays(items, { start: new Date(2026, 5, 1), end: new Date(2026, 6, 1) });
    expect(events).toHaveLength(3);
    const party = events.find((e) => e.key.startsWith('bday-party:'));
    expect(party).toBeDefined();
    expect(party!.allDay).toBe(false);
    expect(party!.start.getHours()).toBe(15);
    expect(party!.end.getHours()).toBe(18);
    expect(party!.location).toBe('Garten');
    expect(party!.sourceModuleId).toBe('birthdays');
  });

  it('computes countdown, turning age, milestone flag and upcoming sort order', () => {
    const now = new Date(2026, 4, 10); // May 10, 2026
    const a: Birthday = { id: 'a', name: 'Oma', month: 5, day: 14, year: 1956, createdAt: 1 }; // turns 70 in 4 days
    const b: Birthday = { id: 'b', name: 'Leo', month: 5, day: 10, year: 2019, createdAt: 2 }; // today, turns 7
    const c: Birthday = { id: 'c', name: 'Tom', month: 1, day: 5, year: 1990, createdAt: 3 }; // next year

    const infoA = nextBirthdayInfo(a, now);
    expect(infoA.daysUntil).toBe(4);
    expect(infoA.age).toBe(70);
    expect(infoA.isMilestone).toBe(true);

    const sorted = sortBirthdaysUpcoming([c, a, b], now);
    expect(sorted.map((x) => x.birthday.id)).toEqual(['b', 'a', 'c']);
    expect(sorted[0].isToday).toBe(true);
  });

  it('manages gift ideas, status cycling and archiving into pastGifts', () => {
    birthdays.set([{ id: 'b1', name: 'Mia', month: 5, day: 10, createdAt: 1 }]);
    addGiftIdea('b1', 'Lego-Set', '35 €');
    let cur = birthdays.get()[0];
    expect(cur.gifts).toHaveLength(1);
    expect(cur.gifts![0].status).toBe('idea');

    const giftId = cur.gifts![0].id;
    cycleGiftStatus('b1', giftId);
    expect(birthdays.get()[0].gifts![0].status).toBe('bought');
    cycleGiftStatus('b1', giftId);
    expect(birthdays.get()[0].gifts![0].status).toBe('wrapped');

    archiveGiftIdea('b1', giftId, 2026);
    cur = birthdays.get()[0];
    expect(cur.gifts).toBeUndefined();
    expect(cur.pastGifts).toEqual([{ year: 2026, title: 'Lego-Set' }]);
  });

  it('registers itself as a standardized Mini-App calendar provider', () => {
    expect(getCalendarProviders().some((p) => p.moduleId === 'birthdays')).toBe(true);
  });

  it('persists defaultView safely and falls back to upcoming for older or invalid payloads', () => {
    birthdaySettingsStore.restore({ showInCalendar: false });
    expect(birthdaySettingsStore.get()).toEqual({ showInCalendar: false, defaultView: 'upcoming' });

    birthdaySettingsStore.restore({ showInCalendar: true, defaultView: 'months' });
    expect(birthdaySettingsStore.get()).toEqual({ showInCalendar: true, defaultView: 'months' });

    birthdaySettingsStore.restore({ showInCalendar: true, defaultView: 'invalid' });
    expect(birthdaySettingsStore.get().defaultView).toBe('upcoming');
  });
});
