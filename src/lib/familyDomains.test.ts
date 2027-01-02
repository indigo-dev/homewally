import { describe, expect, it } from 'vitest';
import type { Member, Timetable } from '../types';
import type { Birthday } from './birthdays';
import type { LocalEvent } from './localEvents';
import type { MealsState } from './meals';
import type { PinboardNote as Todo } from './pinboard';
import {
  DOMAIN_PREREQUISITES,
  EXCLUDED_LOCAL_DOMAINS,
  EXTENDED_SYNC_DOMAINS,
  exportDomainBackup,
  isExcludedLocalDomain,
  isSyncDomain,
  localFamilyDomain,
  mapMemberIdsToShared,
  parseDomainBackup,
  previewDomainAdoption,
  pruneRemovedMemberFromRecord,
  resolveLocalMemberId,
  resolveSharedMemberId,
  toSharedBirthday,
  toSharedLocalEvent,
  toSharedMealRecords,
  toSharedMember,
  toSharedPinboardFact,
  toSharedSchoolSubjects,
  toSharedSchoolTimetable,
  toSharedPinboardNote,
  type DomainPayloadMap,
  type ExtendedSyncDomain,
} from './familyDomains';

const sampleTimetable: Timetable = {
  schoolType: 'grundschule',
  periods: [{ start: '08:00', end: '08:45' }],
  cells: [['ma'], ['de'], ['en'], ['sp'], ['ku']],
};

describe('stable person mapping decoupled from device permissions', () => {
  it('strips photo avatars, demo members, timetables and never embeds device roles', () => {
    const photoMember: Member = {
      id: 'm-lena',
      name: 'Lena',
      color: '#a855f7',
      avatar: { type: 'image', dataUrl: 'data:image/jpeg;base64,SECRET_PHOTO' },
      timetable: sampleTimetable,
    };
    const shared = toSharedMember(photoMember);
    expect(shared).toEqual({
      id: 'm-lena',
      payload: { name: 'Lena', color: '#a855f7', avatar: { type: 'initials' } },
    });
    expect(JSON.stringify(shared)).not.toContain('SECRET_PHOTO');
    expect(JSON.stringify(shared)).not.toContain('timetable');

    const emojiMember: Member = { id: 'm-max', name: 'Max', color: '#22a06b', avatar: { type: 'emoji', value: '🦖' } };
    expect(toSharedMember(emojiMember)?.payload.avatar).toEqual({ type: 'emoji', value: '🦖' });

    const demoMember: Member = { id: 'demo-1', name: 'Demo', color: '#3b82f6', avatar: { type: 'initials' }, demo: true };
    expect(toSharedMember(demoMember)).toBeNull();
  });

  it('maps local member IDs to shared person IDs and prunes removed members per domain', () => {
    const linkMap = { localToShared: { localA: 'fam-lena', localB: 'fam-max' } };
    expect(resolveSharedMemberId('localA', linkMap)).toBe('fam-lena');
    expect(resolveLocalMemberId('fam-lena', linkMap)).toBe('localA');
    expect(mapMemberIdsToShared(['localA', 'demo-x', 'localB', 'localA'], linkMap)).toEqual(['fam-lena', 'fam-max']);

    // Todos: stays unassigned instead of deleting task (for both notes and permanent facts)
    expect(
      pruneRemovedMemberFromRecord('pinboard', { text: 'Müll raus', memberIds: ['fam-lena', 'fam-max'], done: false }, 'fam-lena'),
    ).toEqual({ text: 'Müll raus', memberIds: ['fam-max'], done: false });
    expect(
      pruneRemovedMemberFromRecord(
        'pinboard',
        { kind: 'fact', category: 'sizes', title: 'Sitzknochenabstand', value: '13 cm', memberIds: ['fam-lena'] },
        'fam-lena',
      ),
    ).toEqual({ kind: 'fact', category: 'sizes', title: 'Sitzknochenabstand', value: '13 cm', memberIds: [] });

    // Local events: strips from root AND occurrence overrides
    expect(
      pruneRemovedMemberFromRecord(
        'localEvents',
        {
          title: 'Training',
          date: '2026-12-20',
          allDay: false,
          startTime: '16:00',
          endTime: '17:00',
          timeZone: 'Europe/Berlin',
          repeat: 'weekly',
          memberIds: ['fam-lena', 'fam-max'],
          overrides: { '2026-12-27': { memberIds: ['fam-lena'] } },
        },
        'fam-lena',
      ),
    ).toMatchObject({ memberIds: ['fam-max'], overrides: { '2026-12-27': { memberIds: [] } } });

    // Meals: clears cookMemberId, keeps planned meal
    expect(
      pruneRemovedMemberFromRecord(
        'meals',
        { kind: 'slot', ymd: '2026-12-20', slot: 'dinner', customTitle: 'Pasta', cookMemberId: 'fam-lena' },
        'fam-lena',
      ),
    ).toEqual({ kind: 'slot', ymd: '2026-12-20', slot: 'dinner', customTitle: 'Pasta' });

    // School: removes child-scoped timetable (returns null for tombstone) while keeping subjects & other children
    expect(pruneRemovedMemberFromRecord('school', { kind: 'timetable', memberId: 'fam-lena', ...sampleTimetable }, 'fam-lena')).toBeNull();
    expect(
      pruneRemovedMemberFromRecord('school', { kind: 'timetable', memberId: 'fam-max', ...sampleTimetable }, 'fam-lena'),
    ).not.toBeNull();
    expect(pruneRemovedMemberFromRecord('school', { kind: 'subjects', colors: { ma: '#3b82f6' }, custom: [] }, 'fam-lena')).toEqual({
      kind: 'subjects',
      colors: { ma: '#3b82f6' },
      custom: [],
    });
  });

  it('strictly excludes cycle, photos, calendars, voice and launcher from sync', () => {
    for (const excluded of EXCLUDED_LOCAL_DOMAINS) {
      expect(isExcludedLocalDomain(excluded)).toBe(true);
      expect(isSyncDomain(excluded)).toBe(false);
      expect(() => localFamilyDomain(excluded as unknown as ExtendedSyncDomain, { role: 'admin', enabled: true })).toThrow();
    }
    expect(DOMAIN_PREREQUISITES.pinboard).toEqual(['members']);
    expect(DOMAIN_PREREQUISITES.localEvents).toEqual(['members']);
    expect(DOMAIN_PREREQUISITES.meals).toEqual(['members']);
    expect(DOMAIN_PREREQUISITES.school).toEqual(['members']);
    expect(DOMAIN_PREREQUISITES.birthdays).toEqual([]);
  });
});

describe('domain sanitizers, adoption preview and per-domain contract matrix', () => {
  it('sanitizes todos (without board coordinates), events (with series/exceptions/tz), meals, birthdays and school', () => {
    const linkMap = { localToShared: { m1: 'fam-1' } };
    const todo: Todo = {
      id: 't1',
      text: 'Brot backen',
      memberIds: ['m1'],
      due: '2026-12-21',
      done: false,
      createdAt: 1,
      x: 420,
      y: 180,
      size: 1.4,
      z: 9,
      boards: { 'phone:m1': { x: 5, y: 72, size: 1 } },
    };
    const sharedTodo = toSharedPinboardNote(todo, linkMap);
    expect(sharedTodo).toEqual({ id: 't1', payload: { text: 'Brot backen', memberIds: ['fam-1'], due: '2026-12-21', done: false } });
    expect(sharedTodo?.payload).not.toHaveProperty('x');

    const sharedFact = toSharedPinboardFact(
      {
        id: 'f1',
        category: 'codes',
        title: 'Fahrradschloss',
        value: '4829',
        note: 'Keller',
        memberIds: ['m1'],
        masked: true,
        createdAt: 1,
      },
      linkMap,
    );
    expect(sharedFact).toEqual({
      id: 'fact:f1',
      payload: {
        kind: 'fact',
        category: 'codes',
        title: 'Fahrradschloss',
        value: '4829',
        note: 'Keller',
        memberIds: ['fam-1'],
        masked: true,
      },
    });

    const ev: LocalEvent = {
      id: 'ev1',
      title: 'Klavier',
      date: '2026-12-18',
      allDay: false,
      startTime: '15:00',
      endTime: '15:45',
      timeZone: 'Europe/Berlin',
      repeat: 'weekly',
      until: '2027-06-30',
      exdates: ['2026-12-25'],
      overrides: { '2027-01-01': { date: '2027-01-02', startTime: '11:00', memberIds: ['m1'] } },
      memberIds: ['m1'],
      createdAt: 1,
    };
    const sharedEv = toSharedLocalEvent(ev, linkMap);
    expect(sharedEv?.payload).toMatchObject({
      timeZone: 'Europe/Berlin',
      until: '2027-06-30',
      exdates: ['2026-12-25'],
      memberIds: ['fam-1'],
      overrides: { '2027-01-01': { date: '2027-01-02', startTime: '11:00', memberIds: ['fam-1'] } },
    });

    const meals: MealsState = {
      recipes: [{ id: 'r1', name: 'Lasagne', emoji: '🍝', color: '#f97316', prepMin: 25, servings: 4, tags: [], ingredients: [] }],
      favoriteIds: [],
      plan: { '2026-12-20:dinner': { recipeId: 'r1', cookMemberId: 'm1', notes: 'Mit Salat' } },
    };
    const mealRecs = toSharedMealRecords(meals, linkMap);
    expect(mealRecs.map((r) => r.id)).toEqual(['slot:2026-12-20:dinner', 'recipe:r1']);
    expect(mealRecs[0].payload).toMatchObject({ kind: 'slot', cookMemberId: 'fam-1' });

    const bday: Birthday = { id: 'b1', name: 'Oma', month: 5, day: 12, year: 1954, group: 'family', createdAt: 1 };
    const demoBday: Birthday = { id: 'demo-b', name: 'Demo', month: 1, day: 1, demo: true, createdAt: 1 };
    expect(toSharedBirthday(bday)).toEqual({ id: 'b1', payload: { name: 'Oma', month: 5, day: 12, year: 1954, group: 'family' } });
    expect(toSharedBirthday(demoBday)).toBeNull();

    expect(toSharedSchoolTimetable('m1', sampleTimetable, linkMap)).toMatchObject({
      id: 'tt:fam-1',
      payload: { kind: 'timetable', memberId: 'fam-1' },
    });
    expect(toSharedSchoolSubjects({ colors: { de: '#ef4444' }, custom: [] })).toEqual({
      id: 'subjects',
      payload: { kind: 'subjects', colors: { de: '#ef4444' }, custom: [] },
    });
  });

  it('previews adoption without merging automatically', () => {
    const preview = previewDomainAdoption(
      'pinboard',
      [
        { id: 't1', payload: { text: 'Milch holen', memberIds: [], done: false } },
        { id: 't2', payload: { text: 'Privat', memberIds: [], done: false } },
      ],
      [
        { id: 't1', payload: { text: 'Milch holen (Bio)', memberIds: [], done: false } },
        { id: 't3', payload: { text: 'Familie', memberIds: [], done: false } },
      ],
      2,
    );
    expect(preview.onlyLocal.map((r) => r.id)).toEqual(['t2']);
    expect(preview.onlyFamily.map((r) => r.id)).toEqual(['t3']);
    expect(preview.overlaps).toHaveLength(1);
    expect(preview.overlaps[0].identical).toBe(false);
    expect(preview.excludedDemoCount).toBe(2);
  });

  const samplePayloads: { [K in ExtendedSyncDomain]: [DomainPayloadMap[K], DomainPayloadMap[K]] } = {
    members: [
      { name: 'Lena', color: '#a855f7', avatar: { type: 'initials' } },
      { name: 'Lena M.', color: '#a855f7', avatar: { type: 'emoji', value: '🦄' } },
    ],
    pinboard: [
      { text: 'Müll raus', memberIds: ['m1'], done: false },
      { text: 'Müll raus', memberIds: ['m1'], done: true, doneAt: 2000 },
    ],
    localEvents: [
      {
        title: 'Zahnarzt',
        date: '2026-12-22',
        allDay: false,
        startTime: '15:00',
        endTime: '15:45',
        timeZone: 'Europe/Berlin',
        repeat: 'none',
        memberIds: ['m1'],
      },
      {
        title: 'Zahnarzt Kontrolle',
        date: '2026-12-22',
        allDay: false,
        startTime: '16:00',
        endTime: '16:45',
        timeZone: 'Europe/Berlin',
        repeat: 'none',
        memberIds: ['m1'],
      },
    ],
    meals: [
      { kind: 'slot', ymd: '2026-12-22', slot: 'dinner', customTitle: 'Suppe' },
      { kind: 'slot', ymd: '2026-12-22', slot: 'dinner', customTitle: 'Pizza', cookMemberId: 'm1' },
    ],
    birthdays: [
      { name: 'Oma', month: 5, day: 12, year: 1954 },
      { name: 'Oma Helga', month: 5, day: 12, year: 1954, notes: 'Blumen' },
    ],
    school: [
      { kind: 'timetable', memberId: 'm1', ...sampleTimetable },
      { kind: 'timetable', memberId: 'm1', ...sampleTimetable, schoolType: 'gymnasium' },
    ],
    waste: [
      { name: 'Papier', color: '#2563eb' },
      { name: 'Altpapier', color: '#1d4ed8' },
    ],
    prepping: [
      { kind: 'item', name: 'Wasser', qty: 12 },
      { kind: 'item', name: 'Wasser', qty: 24 },
    ],
    cleaning: [
      { kind: 'task', title: 'Küche', frequency: 'weekly' },
      { kind: 'task', title: 'Küche & Herd', frequency: 'weekly' },
    ],
    reminders: [
      { kind: 'item', entityId: 'e1', title: 'Gasprüfung', dueDate: '2027-05-01' },
      { kind: 'item', entityId: 'e1', title: 'Gasprüfung', dueDate: '2029-05-01' },
    ],
    pets: [
      { kind: 'pet', name: 'Bello', species: 'dog' },
      { kind: 'pet', name: 'Bello', species: 'dog', weight: '29 kg' },
    ],
    health: [
      { kind: 'vaccine', memberId: 'm1', name: 'Tetanus', lastDate: '2020-05-01' },
      { kind: 'vaccine', memberId: 'm1', name: 'Tetanus', lastDate: '2026-11-01' },
    ],
    flatshare: [
      { kind: 'supply', name: 'Spüli', status: 'ok' },
      { kind: 'supply', name: 'Spüli', status: 'low' },
    ],
    games: [
      { kind: 'record', key: 'gems', scores: { m1: 1200 } },
      { kind: 'record', key: 'gems', scores: { m1: 2400 } },
    ],
    weather: [
      { kind: 'place', name: 'Frankfurt', lat: 50.11, lon: 8.68 },
      { kind: 'place', name: 'Frankfurt am Main', lat: 50.11, lon: 8.68 },
    ],
    departures: [
      { kind: 'stop', id: 'stop-1', name: 'Hauptwache', walkMin: 5 },
      { kind: 'stop', id: 'stop-1', name: 'Hauptwache', walkMin: 7 },
    ],
    study: [
      { name: 'Mathe I', credits: 6 },
      { name: 'Mathe I (VL)', credits: 6 },
    ],
    timer: [
      { kind: 'session', subject: 'Lesen', minutes: 15 },
      { kind: 'session', subject: 'Lesen', minutes: 20 },
    ],
    finance: [
      { title: 'Bäcker', amountCents: 650 },
      { title: 'Bäcker & Kaffee', amountCents: 950 },
    ],
    meds: [
      { name: 'Vitamin D', dosage: '1000 IE' },
      { name: 'Vitamin D', dosage: '2000 IE' },
    ],
    training: [
      { kind: 'plan', title: 'Laufen', durationMin: 30 },
      { kind: 'plan', title: 'Laufen', durationMin: 45 },
    ],
    myday: [
      { text: 'Steuerbeleg', memberIds: ['m1'], due: '2026-12-25', bucket: 'morning', done: false, createdAt: 1000 },
      { text: 'Steuerbeleg', memberIds: ['m1'], due: '2026-12-25', bucket: 'morning', done: true, createdAt: 1000, doneAt: 2000 },
    ],
    sharedCalendars: [
      { kind: 'calendar', source: 'ics', name: 'Verein', memberIds: ['m1'], status: 'ok', loadedAt: 1000 },
      { kind: 'calendar', source: 'ics', name: 'Verein', memberIds: ['m1', 'm2'], status: 'ok', loadedAt: 2000 },
    ],
  };

  it.each(EXTENDED_SYNC_DOMAINS)('verifies enablement, roles, deletion tombstones, conflicts, export and revocation for %s', (domain) => {
    const [v1, v2] = samplePayloads[domain];
    const adapter = localFamilyDomain(domain, { role: 'editor', enabled: false });

    // Disabled by default: editor cannot enable or write
    expect(adapter.setEnabled(true)).toBe(false);
    expect(adapter.put('rec-1', v1, 0)).toEqual({ status: 'denied' });

    // Admin enables area explicitly
    adapter.setRole('admin');
    expect(adapter.setEnabled(true)).toBe(true);

    // Create & update with optimistic concurrency
    expect(adapter.put('rec-1', v1, 0)).toEqual({ status: 'confirmed', revision: 1 });
    expect(adapter.put('rec-1', v2, 0)).toEqual({ status: 'conflict', revision: 1 });
    expect(adapter.put('rec-1', v2, 1)).toEqual({ status: 'confirmed', revision: 2 });

    // Reader can read & export confirmed state, never write or delete
    adapter.setRole('reader');
    expect(adapter.put('rec-2', v1, 0)).toEqual({ status: 'denied' });
    expect(adapter.remove('rec-1', 2)).toEqual({ status: 'denied' });
    const exported = adapter.exportBackup();
    const parsed = parseDomainBackup(exported);
    expect(parsed).toEqual({ format: 'homewally-family-domain', version: 1, domain, records: [{ id: 'rec-1', payload: v2 }] });

    // Editor deletes via tombstone (stale revision conflicts; double-delete is satisfied)
    adapter.setRole('editor');
    expect(adapter.remove('rec-1', 1)).toEqual({ status: 'conflict', revision: 2 });
    expect(adapter.remove('rec-1', 2)).toEqual({ status: 'confirmed', revision: 3 });
    expect(adapter.remove('rec-1', 3)).toEqual({ status: 'satisfied', revision: 3 });
    expect(adapter.tombstoneCount()).toBe(1);
    // Export excludes tombstones
    expect(parseDomainBackup(adapter.exportBackup()).records).toEqual([]);

    // Revocation clears state and blocks access & export
    adapter.revoke();
    expect(adapter.put('rec-3', v1, 0)).toEqual({ status: 'denied' });
    expect(() => adapter.exportBackup()).toThrow('Access denied');

    // Direct export/parse guards
    expect(() => exportDomainBackup('none' as never, domain, [])).toThrow();
    expect(() => parseDomainBackup('{"format":"wrong","version":1,"domain":"pinboard","records":[]}')).toThrow();
  });
});
