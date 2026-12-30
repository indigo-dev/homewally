import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStorage } from '../test/fakeStorage';
import {
  BASIC_BIRTHDAY_FEATURES,
  addGiftIdea,
  addPastGift,
  giftAccess,
  lifeYears,
  missingMemory,
  archiveGiftIdea,
  birthdaySettingsStore,
  birthdays,
  birthdaysInYearByDay,
  changeGiftWithUndo,
  upcomingCelebration,
  cycleGiftStatus,
  defaultBirthdayFeature,
  expandBirthdays,
  groupUpcomingByMonth,
  isBirthdayFeatureEnabled,
  moveBirthdayFeatureToIndex,
  nextBirthdayInfo,
  parseBirthdaySettings,
  pruneBirthdaysMember,
  setBirthdayFeatureEnabled,
  sortBirthdaysUpcoming,
  visibleBirthdayFeatures,
  type Birthday,
} from './birthdays';
import { getCalendarProviders } from '../modules/calendarProviders';
import { registerPetLookup } from '../modules/petLookup';

describe('years of life', () => {
  const now = new Date(2026, 11, 30, 12);
  const lena: Birthday = { id: 'l', name: 'Lena', month: 1, day: 4, year: 2018, memberId: 'm', createdAt: 0 };

  it('has one entry per birthday up to the next one and keeps its presents secret', () => {
    const years = lifeYears(
      {
        ...lena,
        pastGifts: [
          { year: 2026, title: 'Skates' },
          { year: 2027, title: 'Surprise' },
        ],
      },
      now,
    );
    expect(years).toHaveLength(9);
    expect(years[0]).toEqual({ age: 1, year: 2019, gifts: [] });
    expect(years[7]).toEqual({ age: 8, year: 2026, gifts: ['Skates'] });
    expect(years[8]).toEqual({ age: 9, year: 2027, gifts: [] });
  });

  it('shows a single candle without a birth year or before the first birthday is known', () => {
    expect(lifeYears({ ...lena, year: undefined }, now)).toEqual([{ gifts: [] }]);
    expect(lifeYears({ ...lena, year: 2027 }, now)).toEqual([{ gifts: [] }]);
    expect(lifeYears({ ...lena, year: 1800 }, now)).toHaveLength(1);
  });

  it('protects gift plans of people in the household', () => {
    expect(giftAccess(lena, 'm')).toBe('hidden');
    expect(giftAccess(lena, null)).toBe('covered');
    expect(giftAccess(lena, 'papa')).toBe('open');
    expect(giftAccess({ ...lena, memberId: undefined }, null)).toBe('open');
  });

  it('asks for a week what there was, until it is noted', () => {
    const on = (day: number) => missingMemory([lena], new Date(2027, 0, day, 9));
    expect(on(3)).toBeUndefined();
    expect(on(4)).toBeUndefined();
    expect(on(5)).toMatchObject({ birthday: { id: 'l' }, age: 9 });
    expect(on(11)).toBeDefined();
    expect(on(12)).toBeUndefined();
    expect(missingMemory([{ ...lena, memberId: undefined }], new Date(2027, 0, 5))).toBeUndefined();
    birthdays.set([lena]);
    addPastGift('l', 2027, '  Skates ');
    addPastGift('l', 2027, ' ');
    expect(birthdays.get()[0].pastGifts).toEqual([{ year: 2027, title: 'Skates' }]);
    expect(missingMemory(birthdays.get(), new Date(2027, 0, 5))).toBeUndefined();
    birthdays.set([]);
  });
});

describe('birthdays Mini-App logic', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage());
    birthdays.set([]);
  });

  it('keeps the selected occurrence separate from the next birthday and the one-off party', () => {
    const b = {
      id: 'b',
      name: 'Ben',
      year: 2000,
      month: 2,
      day: 29,
      createdAt: 1,
      celebration: { date: '2026-02-27', showInCalendar: true },
    };
    const today = new Date(2026, 1, 28);
    expect(nextBirthdayInfo(b, today)).toMatchObject({ age: 26, isToday: true });
    expect(nextBirthdayInfo(b, today, 2024)).toMatchObject({ date: new Date(2024, 1, 29), age: 24, isToday: false });
    expect(nextBirthdayInfo(b, today, 2027)).toMatchObject({ date: new Date(2027, 1, 28), age: 27, isToday: false });
    expect(upcomingCelebration(b, today)).toBeUndefined();
    expect(upcomingCelebration(b, new Date(2026, 1, 27, 12))).toEqual(b.celebration);
    const events = expandBirthdays([b], { start: new Date(2026, 1, 27), end: new Date(2026, 2, 1) });
    expect(events.filter((e) => e.birthdayCelebration)).toMatchObject([{ birthdayId: 'b', allDay: true, start: new Date(2026, 1, 27) }]);
  });

  it.each([undefined, 2026])('restores a complete gift without undoing newer edits (archive: %s)', (year) => {
    const gift = { id: 'g', title: 'Kurs', status: 'wrapped' as const, price: '45 €', note: 'Sa' };
    const original = { id: 'b', name: 'Anna', month: 12, day: 22, createdAt: 1, gifts: [gift], pastGifts: [{ title: 'Kurs', year: 2026 }] };
    birthdays.set([original]);
    const undo = changeGiftWithUndo(original, 'g', year);
    expect(birthdays.get()[0].gifts).toBeUndefined();
    addGiftIdea('b', 'Buch');
    expect(undo?.()).toBe(true);
    expect(birthdays.get()[0].gifts).toMatchObject([gift, { title: 'Buch' }]);
    expect(birthdays.get()[0].pastGifts).toEqual(original.pastGifts);
    expect(undo?.()).toBe(false);
    expect(changeGiftWithUndo(original, 'g', year)).toBeUndefined();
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

  it('persists modular feature order safely, locks basic upcoming, and migrates legacy defaultView', () => {
    birthdaySettingsStore.restore({ showInCalendar: false });
    expect(BASIC_BIRTHDAY_FEATURES).toEqual(['upcoming']);
    expect(birthdaySettingsStore.get()).toEqual({
      showInCalendar: false,
      featureOrder: ['upcoming', 'year'],
      enabledFeatures: { upcoming: true, year: true },
    });
    expect(defaultBirthdayFeature(birthdaySettingsStore.get())).toBe('upcoming');

    // Legacy backup with defaultView: 'months' smoothly maps to year view first
    birthdaySettingsStore.restore({ showInCalendar: true, defaultView: 'months' });
    expect(birthdaySettingsStore.get().featureOrder).toEqual(['year', 'upcoming']);
    expect(defaultBirthdayFeature(birthdaySettingsStore.get())).toBe('year');

    // Basic feature 'upcoming' can never be disabled
    setBirthdayFeatureEnabled('upcoming', false);
    expect(isBirthdayFeatureEnabled(birthdaySettingsStore.get(), 'upcoming')).toBe(true);
    expect(parseBirthdaySettings({ enabledFeatures: { upcoming: false, year: false } }).enabledFeatures.upcoming).toBe(true);

    // Disabling year falls back to upcoming; reordering changes start view
    setBirthdayFeatureEnabled('year', false);
    expect(visibleBirthdayFeatures(birthdaySettingsStore.get())).toEqual(['upcoming']);
    expect(defaultBirthdayFeature(birthdaySettingsStore.get())).toBe('upcoming');

    setBirthdayFeatureEnabled('year', true);
    moveBirthdayFeatureToIndex('year', 0);
    expect(defaultBirthdayFeature(birthdaySettingsStore.get())).toBe('year');
  });

  it('groups upcoming birthdays across the next 12 months in chronological order and maps year calendar days', () => {
    const now = new Date(2026, 11, 13); // Dec 13, 2026
    const items: Birthday[] = [
      { id: '1', name: 'Oma', month: 12, day: 20, year: 1950, createdAt: 1 },
      { id: '2', name: 'Leo', month: 1, day: 5, year: 2019, createdAt: 2 },
      { id: '3', name: 'Mia', month: 2, day: 29, year: 2020, createdAt: 3 },
      { id: '4', name: 'Tim', month: 1, day: 5, year: 1995, createdAt: 4 },
      { id: '5', name: 'Ben', month: 12, day: 5, year: 2010, createdAt: 5 },
    ];
    const sorted = sortBirthdaysUpcoming(items, now);
    const groups = groupUpcomingByMonth(sorted);
    expect(groups.map((g) => `${g.year}-${g.monthIndex}`)).toEqual(['2026-11', '2027-0', '2027-1', '2027-11']);
    expect(groups[1].items.map((x) => x.birthday.name)).toEqual(['Leo', 'Tim']);

    // Year calendar maps Feb 29 -> Feb 28 in non-leap year 2026 and groups same-day birthdays
    const byDay = birthdaysInYearByDay(items, 2026);
    expect(byDay.get('2026-2-28')?.map((e) => e.birthday.name)).toEqual(['Mia']);
    expect(byDay.get('2026-1-5')?.map((e) => e.birthday.name)).toEqual(['Leo', 'Tim']);
    expect(byDay.get('2026-12-20')?.[0].age).toBe(76);
  });

  it('persists mutually exclusive memberId/petId links, keeps calendar events family-wide, and prunes removed members', () => {
    birthdays.restore([
      { id: 'b-member', name: 'Mia', month: 5, day: 10, year: 2018, memberId: 'm-mia', petId: 'p-ignored', createdAt: 1 },
      { id: 'b-pet', name: 'Bello', month: 8, day: 3, year: 2021, petId: 'p-bello', createdAt: 2 },
    ]);
    const list = birthdays.get();
    expect(list[0].memberId).toBe('m-mia');
    expect(list[0].petId).toBeUndefined();
    expect(list[1].memberId).toBeUndefined();
    expect(list[1].petId).toBe('p-bello');

    // Calendar events always apply to everyone (memberIds stays empty even for linked members)
    const events = expandBirthdays(list, { start: new Date(2026, 0, 1), end: new Date(2027, 0, 1) });
    expect(events).toHaveLength(2);
    expect(events.every((e) => e.memberIds.length === 0)).toBe(true);

    // Removing a family member clears only the link while keeping the birthday intact
    pruneBirthdaysMember('m-mia');
    expect(birthdays.get()[0]).toMatchObject({ id: 'b-member', name: 'Mia', month: 5, day: 10 });
    expect(birthdays.get()[0].memberId).toBeUndefined();
    expect(birthdays.get()[1].petId).toBe('p-bello');

    // Decoupled pet lookup registry accepts providers cleanly
    const listener = vi.fn();
    registerPetLookup({
      subscribe: (fn) => {
        listener(fn);
        return () => undefined;
      },
      getSnapshot: () => [{ id: 'p-bello', name: 'Bello', species: 'dog', icon: '🐶', birthDate: '2021-08-03' }],
    });
    registerPetLookup(null);
    expect(listener).not.toHaveBeenCalled();
  });
});
